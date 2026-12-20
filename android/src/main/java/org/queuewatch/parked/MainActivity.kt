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
import androidx.activity.compose.BackHandler
import androidx.compose.runtime.*

class MainActivity : ComponentActivity() {
    private val planner by lazy { PhonePlanner(applicationContext) }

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
    private val roads by lazy {
        assets.open("roads.txt").bufferedReader().useLines { rows -> rows.map(Road::parse).toList() }
    }
    private val monitor by lazy {
        Monitor(this, roads) { next, corridor, still ->
            road = corridor
            steady = still
            if ((pending != null && next.flags() != pending) ||
                plan?.current(next, elapsedRealtime()) == false)
                clearPlan("Local only · changed or expired")
            if (next.report() != profile.report() && applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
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
            QueueTheme {
                var page by remember { mutableStateOf(Page.HOME) }
                val home = { page = Page.HOME }
                BackHandler(page != Page.HOME && page != Page.REPORT, onBack = home)
                if (page == Page.REPORT) Reports(profile, road, steady, planner, home)
                else Dashboard(page,profile,roads,offlineRoad, resumed, steady,
                    { request.launch(arrayOf(ACCESS_COARSE_LOCATION, ACCESS_FINE_LOCATION)) },
                    { request.launch(arrayOf(CAMERA)) },
                    {
                        clearPlan("Optional · Bedrock review")
                        used = false
                        monitor.start()
                    }, plan, message, used, ::ask, planner.fingerprint) { page = it }
            }
        }
    }
    override fun onSaveInstanceState(outState: Bundle) {
        outState.putBoolean("used", used)
        super.onSaveInstanceState(outState)
    }
}
