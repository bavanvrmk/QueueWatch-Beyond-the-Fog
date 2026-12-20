package org.queuewatch.parked

import android.net.ConnectivityManager
import androidx.activity.ComponentActivity
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import android.net.NetworkCapabilities
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.*

@Composable
internal fun Awareness(p: Profile, road: OfflineRoad?, resumed: Boolean, steady:Boolean, voicePage: Boolean, view:TrafficView?,
              body: @Composable (Notice, Boolean, Int?, Traffic?, Long, Boolean, Boolean, BusWindow?) -> Unit) {
    val context = LocalContext.current
    var audio by remember { mutableStateOf("Muted") }
    var enabled by remember { mutableStateOf(false) }
    var tamil by remember { mutableStateOf(false) }
    var confirmed by remember { mutableStateOf(false) }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()/1000) }
    var online by remember { mutableStateOf(false) }
    val target=view?.road?.takeUnless { it.indexed }
    var window by remember(target?.id) { mutableStateOf<BusWindow?>(null) }
    val speaker = remember { Speaker(context) { audio = it } }
    DisposableEffect(speaker) {
        val lifecycle = (context as? ComponentActivity)?.lifecycle
        val observer = object : DefaultLifecycleObserver {
            override fun onPause(owner: LifecycleOwner) {
                speaker.mute()
                confirmed = false
                enabled = false
            }
        }
        lifecycle?.addObserver(observer)
        onDispose { lifecycle?.removeObserver(observer); speaker.close() }
    }
    val parked = resumed && p.mount != Mount.UNSTEADY && p.mode != Mode.PAUSED && !p.moving
    LaunchedEffect(steady,parked,voicePage) {
        if (!steady || !parked || !voicePage) { enabled = false; confirmed = false; speaker.mute() }
    }
    LaunchedEffect(resumed) {
        val network = context.getSystemService(ConnectivityManager::class.java)
        while (resumed) {
            now = System.currentTimeMillis()/1000
            online = network.getNetworkCapabilities(network.activeNetwork)
                ?.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED) == true
            delay(500)
        }
    }
    var loading by remember(target?.id) { mutableStateOf(target!=null) }
    LaunchedEffect(online,resumed,target?.id) {
        window=null
        loading=false
        if (target==null || !resumed || !online) return@LaunchedEffect
        while (isActive) {
            loading=true
            window=withContext(Dispatchers.IO) {
                try { readTraffic(target) }
                catch (e:CancellationException) { throw e }
                catch (e:Exception) { null }
            }
            now=System.currentTimeMillis()/1000
            loading=false
            delay(if(window==null) 60000L else 45000L)
        }
    }
    val valid=road?.valid(now)==true
    val direction=p.highway?.takeIf {valid && it.road.id=="mumbai-road" && parked}?.dir
    val current=if(online && resumed && view!=null) window?.summary(now,view) else null
    // Manual previews never affect speech or private reports.
    val traffic=current?.takeIf { view?.fix?.dir!=null }
    val value=notice(!parked,online,traffic,p.highway?.dir,now)
    LaunchedEffect(steady,voicePage,value,enabled,tamil,parked,traffic,speaker.ready) {
        if (!steady || !enabled || !parked || !voicePage) { if (speaker.ready) speaker.mute() }
        else {
            val life = if (value == Notice.POSSIBLE) (traffic?.expiry ?: 0L)*1000-System.currentTimeMillis() else 8000L
            val retry = speaker.offer(value,tamil,life)
            if (retry > 0 && retry < life) {
                delay(retry)
                val remaining = (traffic?.expiry ?: 0L)*1000-System.currentTimeMillis()
                if (remaining > 0 && enabled && confirmed) speaker.offer(value,tamil,remaining)
            }
        }
    }

    body(value,valid,direction,current,now,loading,online && resumed,window.takeIf { current != null })
    if (voicePage && parked) {
        Panel {
            Column(Modifier.padding(vertical=16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                Text(if (tamil) value.tamil else value.english, style=Section,
                    modifier=Modifier.semantics { liveRegion=LiveRegionMode.Polite })
                Hint(audio)
            }
        }
        if (!steady) Hint("Speech paused until the phone is steady and temperature is normal.")
        else if (!confirmed) {
            Hint("Use only while parked. Leaving this screen mutes speech.")
            Action("I am parked · set up voice") { confirmed=true }
        } else {
            Action(if (enabled) "Mute" else "Enable speech",enabled=speaker.ready,icon="voice") { enabled= !enabled }
            Action(if (tamil) "Switch to English" else "Switch to தமிழ்",secondary=true) {
                tamil= !tamil
                enabled=false
                speaker.mute()
            }
            Hint("Uses installed voices. Speech stops if you leave this screen or the phone moves.")
        }
    }
}
