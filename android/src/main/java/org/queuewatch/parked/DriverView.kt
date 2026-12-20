package org.queuewatch.parked

import android.annotation.SuppressLint
import android.content.Context
import android.os.SystemClock
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.viewinterop.AndroidView
import org.json.JSONArray
import org.json.JSONObject

internal data class DriverScene(val json:String, val description:String, val validUntil:Long)

internal fun driverScene(
    frame:DemoFrame?, replay:PhoneReplay, now:Long, elapsed:Long,
    tick:Int, bridge:Boolean, running:Boolean, fog:Boolean
):DriverScene {
    val fresh=frame?.takeIf { now in it.timestamp until it.expires }
    val slots=JSONArray()
    val labels=mutableListOf<String>()
    // Mirror and windshield show the nearest known contact in each direction.
    // Keep a matching alert and its own measurements together.
    for(relation in listOf("ahead","behind","oncoming")){
        val rule=replay.rules.single { it.relation==relation }
        val alert=rule.match(fresh,now)
        val peer=alert ?: fresh?.peers?.filter { it.relation==relation && it.gap!=null }?.minByOrNull { it.gap!! }
        val gap=peer?.gap
        if(peer==null || gap==null) {
            slots.put(JSONObject.NULL)
            continue
        }
        val next=if(!bridge && running) replay.nextGap(tick,peer) ?: gap else gap
        slots.put(JSONObject().put("gap",gap).put("next",next)
            .put("closing",peer.closing).put("alert",alert!=null))
        labels.add((if(alert!=null) "Alert: " else "")+peer.text())
    }
    val status=when {
        bridge && fresh==null -> "Waiting for relay"
        bridge -> "API relay"
        fresh==null && tick==0 -> "Press play to begin"
        fresh==null -> "No current sample"
        else -> "Offline replay"
    }
    val json=JSONObject().put("slots",slots).put("status",status)
        .put("running",running && fresh!=null).put("fog",fog)
        .put("time",if(bridge) elapsed/1000.0 else tick/2.0)
    return DriverScene(json.toString(), "Driver view · Rear mirror · $status · "+labels.joinToString(" · "),
        elapsed+(fresh?.let { it.expires-now } ?: 0))
}

// The bundled canvas has no network, file access, or JavaScript bridge to Android.
@SuppressLint("SetJavaScriptEnabled")
private class DriverCanvas(context:Context):WebView(context) {
    private var loaded=false
    private var latest:DriverScene?=null
    init {
        setBackgroundColor(0xff08121c.toInt())
        settings.apply {
            allowFileAccess=false
            allowContentAccess=false
            blockNetworkLoads=true
            javaScriptEnabled=true
        }
        webViewClient=object:WebViewClient(){
            override fun onPageFinished(view:WebView,url:String){
                loaded=true
                latest?.let { showSample(it) }
            }
        }
        val js=context.assets.open("driver.js").bufferedReader().use { it.readText() }
        val html=context.assets.open("driver.html").bufferedReader().use { it.readText() }
            .replace("/*DRIVER_SCRIPT*/",js)
        loadDataWithBaseURL(null,html,"text/html","utf-8",null)
    }
    fun submit(scene:DriverScene){
        if(latest==scene) return
        latest=scene
        if(loaded) showSample(scene)
    }
    private fun showSample(scene:DriverScene){
        val remaining=(scene.validUntil-SystemClock.elapsedRealtime()).coerceAtLeast(0L)
        val command="present(Object.assign(${scene.json},{remaining:$remaining}))"
        if(BuildConfig.DEBUG) {
            evaluateJavascript("$command; [rendered, ...state.slots.map(p=>p?.alert ? p.gap : null)]") { result ->
                android.util.Log.d("QWDriver","Frames and simulated alerts $result")
            }
        } else evaluateJavascript(command,null)
    }
}

@Composable
internal fun DriverView(scene:DriverScene){
    AndroidView(
        factory={ DriverCanvas(it) },
        modifier=Modifier.fillMaxWidth().aspectRatio(9f/16f).clip(rounding)
            .semantics { contentDescription=scene.description },
        update={ it.submit(scene) },
        onRelease={ it.stopLoading(); it.destroy() }
    )
}
