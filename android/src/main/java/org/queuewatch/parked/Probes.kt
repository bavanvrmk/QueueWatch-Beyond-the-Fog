package org.queuewatch.parked

import android.annotation.SuppressLint
import android.media.*
import android.os.Handler
import android.os.SystemClock
import androidx.activity.ComponentActivity
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.lifecycle.ProcessCameraProvider
import java.util.concurrent.Executors

/** One opt-in rear frame per parked check. No preview, recording or image upload. */
class CameraProbe(private val context: ComponentActivity, private val handler: Handler) {
    private val executor = Executors.newSingleThreadExecutor()
    private var provider: ProcessCameraProvider? = null
    private var analysis: ImageAnalysis? = null
    private var generation = 0
    var result = Reading()
        private set
    var detail = Detail.UNKNOWN
        private set
    var analysisMicros: Long? = null
        private set

    fun stop() {
        generation++
        analysis?.let { it.clearAnalyzer(); provider?.unbind(it) }
        analysis = null
        result = Reading()
        detail = Detail.UNKNOWN
        analysisMicros = null
    }

    fun destroy() { stop(); executor.shutdown() }

    @SuppressLint("MissingPermission")
    fun start() {
        stop()
        result = Reading(Band.CHECKING)
        val id = generation
        fun finish(band: Band, value: Detail = Detail.UNKNOWN, micros: Long? = null) {
            if (generation != id) return
            stop()
            result = Reading(band, if (band == Band.READY) SystemClock.elapsedRealtime() else null)
            detail = value
            analysisMicros = micros
        }
        handler.postDelayed({ finish(Band.NO_SAMPLE) }, 6000)
        val future = runCatching { ProcessCameraProvider.getInstance(context) }
            .getOrElse { return finish(Band.NO_SAMPLE) }
        future.addListener({
            if (id == generation) {
                runCatching {
                    val p = future.get()
                    provider = p
                    val lens = CameraSelector.DEFAULT_BACK_CAMERA
                    if (!p.hasCamera(lens)) {
                        finish(Band.ABSENT)
                    } else {
                        val task = ImageAnalysis.Builder()
                            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
                        analysis = task
                        task.setAnalyzer(executor) { frame ->
                            val before = SystemClock.elapsedRealtimeNanos()
                            val value = try {
                                val y = frame.planes.first()
                                frameDetail(y.buffer, frame.width, frame.height, y.rowStride, y.pixelStride)
                            } catch (_: Exception) { Detail.UNKNOWN } finally { frame.close() }
                            val micros = (SystemClock.elapsedRealtimeNanos()-before)/1000
                            handler.post { finish(Band.READY, value, micros) }
                        }
                        p.bindToLifecycle(context, lens, task)
                    }
                }.onFailure { finish(if (it is SecurityException) Band.DENIED else Band.NO_SAMPLE) }
            }
        }, context.mainExecutor)
    }
}

// Silent PCM checks playback progress. It cannot establish audibility or speech quality.
fun probeOutput(audio: AudioManager): Band {
    if (audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).isEmpty()) return Band.ABSENT
    val silence = ByteArray(9600)
    val track = AudioTrack.Builder()
        .setAudioAttributes(AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).build())
        .setAudioFormat(AudioFormat.Builder().setSampleRate(48000)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT).build())
        .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(silence.size).build()
    try {
        if (track.write(silence, 0, silence.size) != silence.size) return Band.NO_SAMPLE
        track.play()
        Thread.sleep(260)
        return when {
            track.playbackHeadPosition <= 0 -> Band.NO_SAMPLE
            audio.getStreamVolume(AudioManager.STREAM_MUSIC) == 0 -> Band.WEAK
            else -> Band.READY
        }
    } finally {
        track.release()
    }
}
