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
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.*
import org.json.JSONObject
import java.net.URL
import javax.net.ssl.HttpsURLConnection

// Read only the fixed public aggregate. No location, image, device ID or planner input.
private fun readTraffic(): Traffic? {
    val api = BuildConfig.TRAFFIC_API
    if (api.isEmpty()) return null
    val url = URL("https://$api.execute-api.ap-south-1.amazonaws.com/v1/corridors/mumbai-road")
    val connection = url.openConnection() as HttpsURLConnection
    try {
        connection.connectTimeout = 3000
        connection.readTimeout = 3000
        connection.instanceFollowRedirects = false
        connection.useCaches = false
        if (connection.responseCode != 200) return null
        val data = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
        if (data.getString("corridor") != "mumbai-road") return null
        val at = data.getLong("observedAt")
        val expires = data.getLong("expiresAt")
        if (at > System.currentTimeMillis()/1000) return null
        if (at-data.getLong("sourceAt") !in 0L..60L || expires-at != 60L) return null
        // A public operator screen is never independent confirmation for speech.
        return Traffic(at, expires)
    } finally { connection.disconnect() }
}

@Composable
fun Awareness(p: Profile, road: OfflineRoad?, resumed: Boolean) {
    val context = LocalContext.current
    var audio by remember { mutableStateOf("Muted") }
    var enabled by remember { mutableStateOf(false) }
    var tamil by remember { mutableStateOf(false) }
    var confirmed by remember { mutableStateOf(false) }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()/1000) }
    var online by remember { mutableStateOf(false) }
    var traffic by remember { mutableStateOf<Traffic?>(null) }
    val speaker = remember { Speaker(context) { audio = it } }
    DisposableEffect(speaker) {
        val lifecycle = (context as? ComponentActivity)?.lifecycle
        val observer = object : DefaultLifecycleObserver {
            override fun onPause(owner: LifecycleOwner) {
                speaker.mute()
                confirmed = false
                enabled = false
                traffic = null
            }
        }
        lifecycle?.addObserver(observer)
        onDispose { lifecycle?.removeObserver(observer); speaker.close() }
    }
    val parked = resumed && p.mount != Mount.UNSTEADY && p.mode != Mode.PAUSED && !p.moving
    LaunchedEffect(parked) {
        if (!parked) { enabled = false; confirmed = false; speaker.mute() }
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
    LaunchedEffect(online,resumed,confirmed) {
        traffic = null
        while (online && resumed && confirmed && BuildConfig.TRAFFIC_API.isNotEmpty()) {
            traffic = withContext(Dispatchers.IO) { runCatching { readTraffic() }.getOrNull() }
            delay(15000)
        }
    }
    val valid = road?.valid(now) == true
    val direction = p.roadDirection.takeIf { valid && p.location == Band.READY && parked }
    val value = notice(!parked,online,traffic,direction,now)
    LaunchedEffect(value,enabled,tamil,parked,traffic,speaker.ready) {
        if (!enabled || !parked) { if (speaker.ready) speaker.mute() }
        else {
            val life = if (value == Notice.POSSIBLE) (traffic?.expiry ?: 0L)*1000-System.currentTimeMillis() else 8000L
            speaker.offer(value,tamil,life)
        }
    }
    CardSection {
        Text("Parked awareness",fontSize=21.sp)
        Text(if (tamil) value.tamil else value.english, Modifier.semantics { liveRegion = LiveRegionMode.Polite })
        Text(if (valid) "Offline NH 65 · Hydernagar – Patancheru · ${road?.bends} mapped bends. No reviewed stop access."
            else "Offline road package unavailable or expired.")
        Text(when (direction) {
            1 -> "Direction toward Patancheru"
            -1 -> "Direction toward Hydernagar"
            else -> "Road match unavailable"
        })
        Text("© OpenStreetMap contributors · ODbL · OSRM")
        if (BuildConfig.TRAFFIC_API.isEmpty()) Text("No live traffic service configured.")
        if (parked && !confirmed) {
            Button({ confirmed = true }) { Text("I am parked · start demo") }
        } else if (parked) {
            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                Button({ enabled = !enabled }, enabled = speaker.ready) { Text(if (enabled) "Mute" else "Enable speech") }
                OutlinedButton({ tamil = !tamil; enabled = false; speaker.mute() }) {
                    Text(if (tamil) "English" else "தமிழ்")
                }
            }
            Text(audio)
            if (tamil) Text("Tamil preview · local language review pending")
        }
    }
}

@Composable
private fun CardSection(body: @Composable ColumnScope.() -> Unit) {
    Surface(shape=MaterialTheme.shapes.large,color=MaterialTheme.colorScheme.surfaceVariant) {
        Column(Modifier.fillMaxWidth().padding(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp),content=body)
    }
}
