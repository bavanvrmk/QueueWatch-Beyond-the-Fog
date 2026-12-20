package org.queuewatch.parked

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import android.media.*
import android.os.*
import android.speech.tts.*

class Speaker(context: Context, private val status: (String)->Unit) {
    private val handler = Handler(Looper.getMainLooper())
    private val audio = context.getSystemService(AudioManager::class.java)
    private val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
    private val request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        .setAudioAttributes(attributes).setWillPauseWhenDucked(true)
        .setOnAudioFocusChangeListener({ change ->
            if (change != AudioManager.AUDIOFOCUS_GAIN) { stop(); status("Audio focus lost") }
        },handler).build()
    private var gate = SpeechGate()
    private var generation = 0
    internal var active = false
        private set
    var ready by androidx.compose.runtime.mutableStateOf(false)
        private set
    private var closed = false
    private var selected: Notice? = null
    private var tts: TextToSpeech? = null
    init {
        tts = TextToSpeech(context.applicationContext) { code ->
            handler.post {
                if (!closed) {
                    ready = code == TextToSpeech.SUCCESS
                    status(if (ready) "Speech ready · muted" else "Speech engine unavailable")
                    tts?.setAudioAttributes(attributes)
                    tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                        override fun onStart(id: String) {}
                        override fun onDone(id: String) = finish(id, false)
                        override fun onError(id: String) = finish(id, true)
                    })
                }
            }
        }
    }
    private fun finish(id: String, failed: Boolean) {
        handler.post {
            if (!closed && id == generation.toString()) {
                if (BuildConfig.DEBUG && !failed) android.util.Log.d("QWVoice","completed")
                stop()
                if (failed) status("Speech unavailable")
            }
        }
    }
    fun stop() {
        generation++
        selected = null
        if (active) {
            if (BuildConfig.DEBUG) android.util.Log.d("QWVoice","stopped")
            active = false
            tts?.stop()
            audio.abandonAudioFocusRequest(request)
        }
    }
    fun mute() { stop(); gate = SpeechGate(); status("Muted") }
    fun close() { closed = true; stop(); tts?.shutdown(); tts = null }
    fun offer(value: Notice, tamil: Boolean, lifetime: Long): Long {
        if (selected == value && lifetime > 0) return 0L
        stop()
        val now = SystemClock.elapsedRealtime()
        val wait = gate.retryDelay(value, now)
        if (wait > 0) return wait
        val engine = tts ?: return 0L
        if (!ready || lifetime <= 0) { selected = null; return 0L }
        val language = if (tamil) "ta" else "en"
        val voice = engine.voices?.firstOrNull {
            it.locale.language == language && !it.isNetworkConnectionRequired &&
                TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty()
        }
        if (voice == null || engine.setVoice(voice) != TextToSpeech.SUCCESS) {
            status("Offline voice unavailable · $language")
            return 0L
        }
        if (audio.requestAudioFocus(request) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            status("Audio focus unavailable")
            return 0L
        }
        active = true
        if (!gate.accept(value,now,now+lifetime,false,true)) {
            active = false
            audio.abandonAudioFocusRequest(request)
            if (value == Notice.POSSIBLE) selected = null
            return 0L
        }
        selected = value
        val id = generation
        status("Offline speech · $language")
        val phrase = if (tamil) value.tamil else value.english
        if (engine.speak(phrase, TextToSpeech.QUEUE_FLUSH, null, id.toString()) == TextToSpeech.ERROR) {
            stop()
            status("Speech unavailable")
        }
        handler.postDelayed({ if (id == generation) stop() }, minOf(lifetime,8000L))
        return 0L
    }
}
