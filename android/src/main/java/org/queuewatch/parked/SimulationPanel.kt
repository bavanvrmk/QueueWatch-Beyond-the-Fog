package org.queuewatch.parked

import android.net.LocalSocket
import android.net.LocalSocketAddress
import android.os.SystemClock
import android.util.Log
import org.json.JSONObject
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.foundation.background
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.*

@Composable
internal fun SimulationPanel(steady:Boolean) {
    val context=LocalContext.current
    var bridge by remember { mutableStateOf(false) }
    var attempt by remember { mutableIntStateOf(0) }
    var tamil by remember { mutableStateOf(false) }
    var audio by remember { mutableStateOf("Muted") }
    val speaker=remember { Speaker(context){ audio=it } }
    DisposableEffect(speaker){ onDispose { speaker.close() } }
    val model=remember(bridge,attempt){ DemoPreview(localVoiceCheck= !bridge) { speaker.mute() } }
    val view=LocalView.current
    var relayBase by remember(model) { mutableStateOf<Long?>(null) }
    fun scenarioNow()=relayBase?.let { it+SystemClock.elapsedRealtime() } ?: System.currentTimeMillis()
    val replay=remember { context.assets.open("parked-replay.json").bufferedReader().use { PhoneReplay(it.readText()) } }
    var playing by remember(model) { mutableStateOf(false) }
    DisposableEffect(view,playing){
        val previous=view.keepScreenOn
        if(playing) view.keepScreenOn=true
        onDispose { view.keepScreenOn=previous }
    }
    var fog by remember { mutableStateOf(true) }
    var driver by remember { mutableStateOf(true) }
    var tick by remember(model) { mutableIntStateOf(0) }
    val history=remember(model) { mutableStateMapOf<String,String>() }
    var frame by remember(model){ mutableStateOf<DemoFrame?>(null) }
    var introduced by remember(model){ mutableStateOf(false) }
    var voiced by remember(model){ mutableStateOf(false) }

    var status by remember(model){ mutableStateOf(if(bridge) "Connecting…" else "Select a sample") }
    DisposableEffect(model){ onDispose { model.clear() } }
    if(BuildConfig.DEBUG && bridge) {
        val sample=frame
        DisposableEffect(sample) {
            val observer=view.viewTreeObserver
            val committed=Runnable {
                if(sample!=null && model.frame==sample) {
                    val unknown=sample.peers.any { it.relation=="unknown" }
                    Log.d("QWLab","commit ${sample.timestamp} ${System.currentTimeMillis()} ${sample.peers.size} $unknown")
                }
            }
            if(sample!=null && observer.isAlive)observer.registerFrameCommitCallback(committed)
            onDispose { if(observer.isAlive)observer.unregisterFrameCommitCallback(committed) }
        }
    }
    LaunchedEffect(model,steady){
        while(isActive){
            model.check(scenarioNow(),steady)
            if(frame!=null && model.frame==null)status="Expired"
            frame=model.frame
            if (!steady && voiced) { voiced=false; speaker.mute() }
            delay(50)
        }
    }
    LaunchedEffect(model,playing) {
        if (!bridge && playing) {
            while(isActive && playing) {
                val now=System.currentTimeMillis()
                frame=model.receive(replay.packet(tick,now),now)
                status="Replay · ${tick/2.0} s"
                if(tick==replay.last){
                    playing=false
                    status="Replay ended"
                    break
                }
                delay(500)
                tick++
            }
        }
    }
    LaunchedEffect(model,frame,voiced) {
        if (!voiced || frame==null) speaker.stop()
        if (!bridge && !playing && tick!=replay.last) return@LaunchedEffect
        val sample=frame ?: return@LaunchedEffect
        for (rule in replay.rules) {
            val peer=rule.match(sample,scenarioNow()) ?: continue
            if(rule.id !in history) {
                if(voiced && steady && (speaker.ready || !tamil)) {
                    val phrase=when(rule.relation) {
                        "behind" -> Notice.DEMO_REAR
                        "oncoming" -> Notice.DEMO_ONCOMING
                        else -> Notice.DEMO_AHEAD
                    }
                    // The model stops playback when the stream expires. A single
                    // packet expires before some offline voices can finish.
                    speaker.offer(phrase,tamil,5000L,introduceReplay=!introduced, demoGap=peer.gap)
                    introduced=true
                }
                val whenSent=if(bridge) "Relay" else "${tick/2.0} s"
                history[rule.id]="$whenSent · ${peer.gap} m · ${peer.closing} km/h"
            }
        }
    }
    if(bridge) {
        // Optional read-only lab relay. This abstract socket has no route to the public feeds.
        val socket=remember(model){ LocalSocket() }
        DisposableEffect(socket){ onDispose { runCatching { socket.close() } } }
        LaunchedEffect(socket){
            try{
                // Anchor before connect so handshake time consumes, never extends, validity.
                val started=SystemClock.elapsedRealtime()
                val input=withContext(Dispatchers.IO){
                    socket.connect(LocalSocketAddress("queuewatch35"))
                    socket.inputStream.bufferedReader()
                }
                status="Waiting for a batch"
                while(isActive){
                    val line=withContext(Dispatchers.IO){
                        val text=StringBuilder()
                        while(text.length<=8192){
                            val byte=input.read()
                            if(byte<0)return@withContext null
                            if(byte==10)return@withContext text.toString()
                            text.append(byte.toChar())
                        }
                        null
                    } ?: break
                    if(relayBase==null) {
                        val hello=JSONObject(line)
                        require(hello.getBoolean("ready") && hello.getBoolean("simulated"))
                        require(SystemClock.elapsedRealtime()-started<1000)
                        relayBase=hello.getLong("serverMs")-started
                        continue
                    }
                    frame=model.receive(line,scenarioNow())
                    status=if(frame==null) "Unavailable" else "API replay"
                }
            }catch(e:CancellationException){ throw e }
            catch(_:Exception){ /* A missing bridge never selects local fixtures. */ }
            if(isActive){
                model.clear()
                frame=null
                status="Disconnected"
            }
        }
    }
    if(driver) {
        val scene=remember(frame,playing,fog,model,tick){
            driverScene(frame,replay,scenarioNow(),SystemClock.elapsedRealtime(),
                tick,bridge,playing || bridge,fog)
        }
        DriverView(scene)
    } else {
        Text(if(bridge) "Simulation · API relay" else "Simulation · Local replay",style=Section)
        val current=replay.rules.mapNotNull { rule ->
            val peer=rule.match(frame,scenarioNow()) ?: return@mapNotNull null
            val label=when(rule.relation){
                "behind" -> "Behind"
                "oncoming" -> "Oncoming"
                else -> "Ahead"
            }
            "$label · "+peer.gap+" m · "+peer.closing+" km/h"
        }
        Column(Modifier.fillMaxWidth().background(if(current.isEmpty()) Color(0xff12283a) else Color(0xff492319),rounding)
            .padding(horizontal=12.dp,vertical=6.dp)) {
            Text(if(current.isEmpty()) "Synthetic vehicles" else "DEMO ALERT · Gap and closing speed",
                style=Small,color=if(current.isEmpty()) Color(0xff74efdc) else Color(0xffffbc79))
            Text(if(current.isEmpty()) "Watching for alerts" else current.joinToString("\n"),
                minLines=2,style=Label,color=Color.White)
        }
        if(bridge) Hint("Read-only relay · Check the source on the operator dashboard.")
        val points=frame?.peers.orEmpty().mapNotNull { peer ->
            val gap=peer.gap ?: return@mapNotNull null
            if(peer.relation=="behind") return@mapNotNull null
            ScenePoint(peer.id.takeLast(3).toInt(),gap.toDouble(),peer.relation=="oncoming")
        }
        val rear=frame?.peers?.firstOrNull { it.id=="sim-003" && it.relation=="behind" }
        HighwayScene("NH 65 · Simulation · $status",
            if(rear!=null) "Behind · 003 · ${rear.gap} m · ${rear.closing} km/h closing"
            else "Schematic only · Fog is a visual effect",points,simulation=true,fog=fog,observer=frame!=null, running=frame!=null && (playing || bridge),
            alert=current.lastOrNull()?.let { "$it closing" })
    }
    if(!bridge) {
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            Box(Modifier.weight(1f)) {
                Action(if(playing) "Pause" else "Play simulation"){
                    if(!playing && (tick==replay.last || tick==0)) {
                        tick=0
                        introduced=false
                        history.clear()
                        speaker.mute()
                    }
                    if(playing) { status="Paused"; speaker.stop() }
                    playing=!playing
                }
            }
            Box(Modifier.weight(1f)) {
                ReplayVoiceButton(voiced,steady,speaker.ready || !tamil) { voiced=!voiced; speaker.mute() }
            }
        }
        Hint("$status · $audio")
        Action("Reset",secondary=true){
            voiced=false
            playing=false
            model.clear()
            frame=null
            tick=0
            introduced=false
            history.clear()
            status="Ready"
        }
    } else Action("Reconnect",secondary=true){ attempt++ }
    Action(if(fog) "Hide simulated fog" else "Show simulated fog",secondary=true){fog=!fog}
    Action(if(driver) "Switch to overview" else "Switch to driver view",secondary=true){driver=!driver}
    Text("Demo alerts",style=Section)
    Hint("Illustrative limits only. No alerts are sent to other vehicles.")
    for(rule in replay.rules) {
        val event=history[rule.id]
        val active=rule.match(frame,scenarioNow())!=null
        Text(rule.title + if(active) " · Active" else if(event!=null) " · Cleared" else "",style=Label)
        Hint("Gap ≤ ${rule.gap} m · Closing ≥ ${rule.closing} km/h")
        if(event!=null) Text("First shown · $event",style=Small)
    }
    Panel {
        Spacer(Modifier.height(12.dp))
        Text(status,style=Label)
        frame?.peers?.forEach {
            Rule()
            Text(it.id,style=Small)
            Text(it.text(),style=Body)
        }
        Hint("Closing speed is positive when the gap shrinks.")
        Spacer(Modifier.height(12.dp))
    }
    Action(if(bridge) "Switch to local replay" else "Connect to API relay",secondary=true){ bridge= !bridge }
    if(bridge) ReplayVoiceButton(voiced,steady,speaker.ready || !tamil) { voiced=!voiced; speaker.mute() }
    Hint(audio)
    Action(if(tamil) "Switch to English" else "Switch to தமிழ்",secondary=true){
        voiced=false
        speaker.mute()
        tamil= !tamil
    }
}

@Composable
private fun ReplayVoiceButton(on:Boolean,steady:Boolean,ready:Boolean,click:()->Unit) {
    Action(when {
        on -> "Mute voice"
        !steady -> "Hold still"
        !ready -> "Offline voice not ready"
        else -> "Parked · Voice on"
    },enabled=on || (steady && ready),secondary=true,click=click)
}
