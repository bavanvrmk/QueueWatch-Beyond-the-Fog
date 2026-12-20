package org.queuewatch.parked

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import android.media.*
import android.os.*
import android.speech.tts.*

class Speaker(context: Context, private val status: (String)->Unit) {
    private val app=context.applicationContext
    private var clip:MediaPlayer?=null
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
                status(if (failed) "Speech unavailable" else "Speech completed")
            }
        }
    }
    fun stop() {
        generation++
        selected = null
        if (active) {
            if (BuildConfig.DEBUG) android.util.Log.d("QWVoice","stopped")
            active = false
            clip?.release()
            clip=null
            tts?.stop()
            audio.abandonAudioFocusRequest(request)
        }
    }
    fun mute() { stop(); gate = SpeechGate(); status("Muted") }
    fun close() { closed = true; stop(); tts?.shutdown(); tts = null }
    fun offer(value: Notice, tamil: Boolean, lifetime: Long, introduceReplay:Boolean=false, demoGap:Int?=null): Long {
        if (selected == value && lifetime > 0) return 0L
        stop()
        val now = SystemClock.elapsedRealtime()
        val wait = gate.retryDelay(value, now)
        if (wait > 0) return wait
        if(closed || lifetime<=0) return 0L
        val recording=if(tamil) null else demoRecording(value,introduceReplay,demoGap)
        val engine=tts
        val language=if(tamil) "ta" else "en"
        if(recording==null){
            if(!ready || engine==null) return 0L
            val voice=engine.voices?.filter {
                it.locale.language==language && !it.isNetworkConnectionRequired &&
                    TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty()
            }?.maxByOrNull { it.quality }
            if(voice==null || engine.setVoice(voice)!=TextToSpeech.SUCCESS){
                status("Offline voice unavailable · $language")
                return 0L
            }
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
        if(recording!=null){
            status("Offline voice · English")
            try {
                val player=MediaPlayer()
                clip=player
                player.setAudioAttributes(attributes)
                app.resources.openRawResourceFd(recording).use {
                    player.setDataSource(it.fileDescriptor,it.startOffset,it.length)
                }
                player.setOnCompletionListener { finish(id.toString(),false) }
                player.setOnErrorListener { _,_,_ -> finish(id.toString(),true); true }
                player.setOnPreparedListener {
                    if(id==generation && !closed) runCatching { it.start() }.onFailure { finish(id.toString(),true) }
                }
                player.prepareAsync()
            } catch(_:Exception){
                stop()
                status("Speech unavailable")
                return 0L
            }
        } else {
            status("Offline speech · $language")
            val phrase=value.spoken(tamil,introduceReplay)
            if(engine?.speak(phrase,TextToSpeech.QUEUE_FLUSH,null,id.toString())!=TextToSpeech.SUCCESS){
                stop()
                status("Speech unavailable")
                return 0L
            }
        }
        handler.postDelayed({ if (id == generation) stop() }, minOf(lifetime,8000L))
        return 0L
    }
}

// Never attach a fixed distance to an arbitrary relay observation.
internal fun demoRecording(value:Notice,first:Boolean,gap:Int?)=when(value){
    Notice.DEMO_ONCOMING -> if(first) R.raw.driver_intro else R.raw.driver_oncoming
    Notice.DEMO_REAR -> R.raw.driver_behind
    Notice.DEMO_AHEAD -> if(gap==100) R.raw.driver_hundred else R.raw.driver_ahead
    else -> null
}
