package org.queuewatch.parked

import android.Manifest.permission.*
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.os.SystemClock.elapsedRealtime
import kotlin.concurrent.thread
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*

class MainActivity : ComponentActivity() {
    private val planner by lazy { PhonePlanner(applicationContext) }
    private var reports by mutableStateOf(false)
    private var road by mutableStateOf<Road?>(null)
    private var steady by mutableStateOf(false)
    private var profile by mutableStateOf(Profile())
    private var plan by mutableStateOf<Proposal?>(null)
    private var message by mutableStateOf("Optional · Bedrock review")
    private var used by mutableStateOf(false)
    private var pending: Flags? = null
    private var ticket = 0

    private fun clearPlan(reason: String) {
        ticket++
        pending = null
        plan = null
        message = reason
        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
            Log.i("QWPlan", reason)
    }

    private fun ask() {
        val flags = profile.flags() ?: return
        if (used) return
        used = true
        pending = flags
        message = "Requesting review…"
        val start = elapsedRealtime()
        val id = ++ticket
        window.decorView.postDelayed({
            if (id == ticket && pending != null) clearPlan("Local only · timed out")
        }, 12000)
        thread {
            val response = runCatching { planner.request(flags) }
            runOnUiThread {
                if (id != ticket) return@runOnUiThread
                pending = null
                val text = response.getOrElse {
                    val reason = (it as? ReviewError)?.reason ?: "Connection unavailable"
                    clearPlan("Local only · $reason")
                    return@runOnUiThread
                }
                val result = validatePlan(flags, start, text, profile, elapsedRealtime())
                if (result == null) {
                    clearPlan("Local only · no valid reply")
                } else {
                    plan = result
                    message = "Bedrock · locally verified"
                    if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
                        Log.i("QWPlan", "Accepted " + result.cards.map { it.wire })
                }
            }
        }
    }
    private val request = registerForActivityResult(RequestMultiplePermissions()) {
        // onResume rechecks all grants.
    }
    private var resumed by mutableStateOf(false)
    private val offlineRoad by lazy { OfflineRoad.load(this) }
    private val monitor by lazy {
        Monitor(this, offlineRoad) { next, corridor, still ->
            road = corridor
            steady = still
            if ((pending != null && next.flags() != pending) ||
                plan?.current(next, elapsedRealtime()) == false)
                clearPlan("Local only · changed or expired")
            if (next != profile && applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
                Log.i("QWProfile", next.report())
            profile = next
        }
    }
    override fun onResume() { super.onResume(); resumed = true; monitor.start() }
    override fun onPause() { resumed = false; monitor.stop(); super.onPause() }
    override fun onDestroy() { monitor.destroy(); super.onDestroy() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        used = savedInstanceState?.getBoolean("used") ?: false
        setContent {
            MaterialTheme(colorScheme = darkColorScheme(primary = mint)) {
                if (reports) Reports(profile, road, steady, planner) { reports = false }
                else Dashboard(profile, offlineRoad, resumed,
                    { request.launch(arrayOf(ACCESS_COARSE_LOCATION, ACCESS_FINE_LOCATION)) },
                    { request.launch(arrayOf(CAMERA)) },
                    {
                        clearPlan("Optional · Bedrock review")
                        used = false
                        monitor.start()
                    }, plan, message, used, ::ask, planner.fingerprint) { reports = true }
            }
        }
    }
    override fun onSaveInstanceState(outState: Bundle) {
        outState.putBoolean("used", used)
        super.onSaveInstanceState(outState)
    }
}

private val mint = Color(0xff81ebc4)
private val muted = Color(0xffb1c1ca)
private val panel = Color(0xff142631)
private val amber = Color(0xffffca82)

@Composable
private fun Dashboard(p: Profile, road: OfflineRoad?, resumed: Boolean, location: () -> Unit, camera: () -> Unit, retry: () -> Unit,
                      plan: Proposal?, message: String, used: Boolean, ask: () -> Unit, fingerprint: String, showReports: () -> Unit) {
    Column(Modifier.fillMaxSize().background(Color(0xff09151d)).safeDrawingPadding()
        .verticalScroll(rememberScrollState()).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("QUEUEWATCH     /     PRE-TRIP", color = mint, fontSize = 12.sp,
            letterSpacing = 2.sp, fontWeight = FontWeight.Bold)
        Text("Phone check", color = Color.White, fontSize = 34.sp, fontWeight = FontWeight.Bold)
        Text("Use only while parked. No vehicle connection needed.", color = muted)
        Awareness(p,road,resumed)
        if (p.moving || p.mount == Mount.UNSTEADY) {
            Text("Movement detected · configuration paused", color = amber)
            return@Column
        }
        OutlinedButton(showReports, Modifier.fillMaxWidth()) { Text("Road reports") }
        Column(Modifier.fillMaxWidth().background(panel, RoundedCornerShape(18.dp)).padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(message, color = mint, fontWeight = FontWeight.Bold)
            if (!used) {
                Text("Share four yes/no results for location, camera, motion and playback with Amazon Bedrock in Mumbai. Uses Wi-Fi or mobile data.", color = muted, fontSize = 14.sp)
                Button(ask, Modifier.fillMaxWidth(), enabled = p.flags() != null) {
                    Text("Share flags for review")
                }
            } else if (plan != null) {
                plan.cards.forEachIndexed { i, card ->
                    Text("${i+1}. ${card.title} · ${card.note}", color = Color.White)
                }
            } else {
                Text("Local checks continue. Tap Check again to start a new session.", color = muted)
            }
        }
        Column(Modifier.fillMaxWidth().background(Color(0xff153b38), RoundedCornerShape(20.dp))
            .padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(when (p.mode) {
                Mode.PAUSED -> "Checks paused"
                Mode.LOCATION_CHECK -> "Fresh location fix"
                Mode.PHONE_ONLY -> "Phone only"
            }, color = mint, fontSize = 23.sp, fontWeight = FontWeight.Bold)
            Text(when (p.mode) {
                Mode.PAUSED -> "Waiting for a usable thermal status."
                Mode.LOCATION_CHECK -> "Location available for pre-trip checks only."
                Mode.PHONE_ONLY -> "No verified location. Local checks only."
            }, color = Color.White)
        }
        Column(Modifier.fillMaxWidth().background(panel, RoundedCornerShape(20.dp))
            .padding(horizontal = 16.dp, vertical = 6.dp)) {
            Metric("Location", p.location)
            Metric("Rear camera", p.camera)
            Metric("Accelerometer", p.acceleration)
            Metric("Gyroscope", p.rotation)
            Metric("Silent playback", p.playback)
            Metric("Thermal status", p.thermal)
        }
        Text(if (p.mount == Mount.UNSTEADY) "Motion detected · braking disabled"
            else "Mount unverified · braking disabled", color = amber, fontWeight = FontWeight.Bold)
        Text("Rear frame · ${p.detail.label}", color = Color.White)
        p.analysisMicros?.let { Text("Frame analysis · $it µs", color = muted) }
        Text("Mount unverified. Rain, fog and lens obstruction may look alike. Visibility unknown. Silent playback cannot confirm audibility.", color = muted, fontSize = 14.sp)
        if (p.location == Band.DENIED || p.location == Band.WEAK)
            OutlinedButton(location, Modifier.fillMaxWidth()) { Text("Allow precise location") }
        if (p.location == Band.OFF) Text("Location is off in Android settings.", color = amber)
        if (p.camera == Band.DENIED)
            OutlinedButton(camera, Modifier.fillMaxWidth()) { Text("Allow camera checks") }
        Button(retry, Modifier.fillMaxWidth(), enabled = message != "Requesting review…") { Text("Check again") }
        if (message.contains("pairing")) {
            androidx.compose.foundation.text.selection.SelectionContainer {
                Text("Pairing fingerprint · $fingerprint", color = muted, fontSize = 13.sp)
            }
        }
        Text("Profile v${p.version}  ·  Raw readings stay on device\nRechecking or reopening repeats permitted checks. Change permissions in Android settings.", color = muted, fontSize = 13.sp)
    }
}

@Composable
private fun Metric(name: String, band: Band) {
    Row(Modifier.fillMaxWidth().padding(vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(name, Modifier.weight(1f), color = Color.White)
        Text(when (band) {
            Band.ABSENT -> "Unavailable"
            Band.UNTESTED -> "Untested"
            Band.DENIED -> "No permission"
            Band.OFF -> "Off"
            Band.CHECKING -> "Checking…"
            Band.NO_SAMPLE -> "No sample"
            Band.STALE -> "Expired"
            Band.WEAK -> "Limited"
            Band.READY -> "Verified"
            Band.WARM -> "Warm"
            Band.HOT -> "Too hot"
        }, color = when (band) {
            Band.READY -> mint
            Band.CHECKING, Band.UNTESTED, Band.DENIED -> muted
            else -> amber
        }, fontWeight = FontWeight.Medium)
    }
}
