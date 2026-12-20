package org.queuewatch.parked

import android.net.LocalSocket
import android.net.LocalSocketAddress
import android.os.SystemClock
import android.util.Log
import androidx.compose.ui.platform.LocalView
import org.json.JSONObject
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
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
    var frame by remember(model){ mutableStateOf<DemoFrame?>(null) }
    var confirmed by remember(model){ mutableStateOf(false) }
    var muted by remember(model){ mutableStateOf(true) }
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
            confirmed=model.confirmed
            if(!model.muted && !speaker.active) model.mute()
            muted=model.muted
            delay(50)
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
    Text(if(bridge) "Simulation · API relay" else "Simulation · Local replay",style=Section)
    Hint("Parked NH 65 sample · Synthetic vehicles only")
    if(bridge) Hint("Read-only relay · Check the source on the operator dashboard.")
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
    if(!bridge) {
        val fixtures=remember { context.assets.open("cooperative.json").bufferedReader().use { it.readText() } }
        Action("Replay two seconds"){
            model.mute()
            frame=model.replay(fixtures,System.currentTimeMillis())
            status="Local sample"
        }
    } else Action("Reconnect",secondary=true){ attempt++ }
    Action(if(bridge) "Switch to local replay" else "Connect to API relay",secondary=true){ bridge= !bridge }
    Hint("Voice check only · Vehicle wording is unreviewed and stays silent.")
    Hint(audio)
    if(!confirmed) Action("I am parked · confirm",enabled=steady && (!bridge || frame!=null)){
        model.confirm(steady)
        confirmed=model.confirmed
    } else if(!muted) Action("Mute"){ model.mute() }
    else {
        Action("Test offline voice",enabled=speaker.ready && steady){
            val life=model.audition(scenarioNow(),steady)
            if(life>0) speaker.offer(Notice.MISSING,tamil,life)
        }
    }
    Action(if(tamil) "Switch to English" else "Switch to தமிழ்",secondary=true){
        model.mute()
        tamil= !tamil
    }
}
