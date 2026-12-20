package org.queuewatch.parked

import android.os.SystemClock.elapsedRealtime
import androidx.activity.compose.LocalActivity
import androidx.activity.ComponentActivity
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import java.util.concurrent.Executors
import kotlinx.coroutines.delay

@Composable
internal fun VisionPanel(steady:Boolean) {
    val context=LocalActivity.current as? ComponentActivity ?: return
    var enabled by remember { mutableStateOf(false) }
    if(!enabled || !steady){
        LaunchedEffect(steady){ if(!steady) enabled=false }
        Action(if(steady) "Start parked camera tracking" else "Hold still for camera tracking",steady) { enabled=true }
        return
    }
    var sample by remember { mutableStateOf<Observation?>(null) }
    var status by remember { mutableStateOf("Starting camera…") }
    var speech by remember { mutableStateOf("Muted") }
    var voice by remember { mutableStateOf(false) }
    val speaker=remember { Speaker(context){ speech=it } }
    DisposableEffect(context) {
        var live=true
        val worker=Executors.newSingleThreadExecutor()
        val task=ImageAnalysis.Builder().setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
        var camera:ProcessCameraProvider?=null
        var detector:Detector?=null
        val future=ProcessCameraProvider.getInstance(context)
        future.addListener({
            if(live) try {
                camera=future.get()
                var last=0L
                var rotation=-1
                task.setAnalyzer(worker){ frame ->
                    val now=elapsedRealtime()
                    try {
                        if(now-last>=160){
                            last=now
                            if(rotation!=frame.imageInfo.rotationDegrees){
                                detector?.close()
                                detector=null
                                rotation=frame.imageInfo.rotationDegrees
                            }
                            val engine=detector ?: Detector(context).also { detector=it }
                            val result=engine.analyze(frame,now)
                            context.mainExecutor.execute {
                                if(live && elapsedRealtime()-now<1200) {
                                    sample=result
                                    status="Camera active"
                                }
                            }
                        }
                    } catch(_:Exception){
                        context.mainExecutor.execute {
                            if(live) { sample=null; status="Analysis unavailable"; task.clearAnalyzer(); camera?.unbind(task) }
                        }
                    } finally { frame.close() }
                }
                camera?.bindToLifecycle(context,CameraSelector.DEFAULT_BACK_CAMERA,task)
            } catch(_:Exception){ status="Camera unavailable" }
        },context.mainExecutor)
        onDispose {
            live=false
            speaker.close()
            task.clearAnalyzer()
            camera?.unbind(task)
            worker.execute { detector?.close() }
            worker.shutdown()
        }
    }
    LaunchedEffect(Unit){
        while(true) {
            delay(100)
            if(sample?.let { elapsedRealtime()-it.time>=1200 }==true){
                sample=null
                status="Camera data expired"
            }
        }
    }
    val snapshot=sample
    val tracks=snapshot?.tracks.orEmpty()
    val notice=when {
        snapshot?.fog==true -> Notice.CAMERA_FOG
        tracks.isNotEmpty() -> Notice.CAMERA_VEHICLE
        else -> null
    }
    LaunchedEffect(notice,voice){
        if(voice && notice!=null) speaker.offer(notice,false,3000L) else speaker.stop()
    }
    Text(status+" · Experimental",style=Label)
    Text(when {
        snapshot?.fog==true -> "Possible fog · glare can look similar"
        snapshot?.score==null -> "Fog unknown · insufficient evidence"
        else -> "Fog unconfirmed"
    },style=Section)
    if(tracks.isEmpty()) Hint("No confirmed tracks · visibility unknown")
    else {
        Text("Vehicle in view",style=Section)
        Canvas(Modifier.fillMaxWidth().height(140.dp).background(Color(0xff102033))){
            for(track in tracks) with(track.hit){
                drawRect(Color(0xff77efd8),Offset(l*size.width,t*size.height),
                    Size((r-l)*size.width,(b-t)*size.height),style=Stroke(2.dp.toPx()))
            }
        }
        tracks.forEach { Text("#"+it.id+" "+it.hit.kind+" · score "+(it.hit.score*100).toInt()+"/100",style=Label) }
    }
    Hint("Frame positions only. No range, speed or direction. Camera images stay in memory.")
    Action("Stop tracking"){ enabled=false }
    Action(if(voice) "Mute camera alerts" else "Enable English camera alerts",speaker.ready || voice,true){
        voice=!voice
        speaker.mute()
    }
    if(voice) Hint(speech)
}
