package org.queuewatch.parked

// Fixed phrases only. The Tamil copy is a parked demonstration pending local review.
enum class Notice(val english: String, val tamil: String) {
    DEMO_ONCOMING("Oncoming vehicle.", "எதிரே வாகனம்."),
    DEMO_REAR("Closing from behind.", "பின்னால் வாகனம்."),
    DEMO_AHEAD("Slower vehicle ahead.", "முன்னால் மெதுவான வாகனம்."),
    CAMERA_VEHICLE("Camera. Vehicle in view.", "கேமராவில் வாகனம் தெரிகிறது."),
    CAMERA_FOG("Camera. Possible fog.", "பனி மூட்டம் இருக்கலாம்."),
    PAUSED("Phone checks paused. Road conditions unknown.", "தொலைபேசி சோதனைகள் நிறுத்தப்பட்டுள்ளன. சாலை நிலை தெரியவில்லை."),
    OFFLINE("Offline. Live traffic unavailable.", "இணைய இணைப்பு இல்லை. நேரடி போக்குவரத்துத் தகவல் கிடைக்கவில்லை."),
    EXPIRED("Traffic data expired. Road conditions unknown.", "போக்குவரத்துத் தகவல் காலாவதியானது. சாலை நிலை தெரியவில்லை."),
    MISSING("Live traffic unavailable. Road conditions unknown.", "நேரடி போக்குவரத்துத் தகவல் கிடைக்கவில்லை. சாலை நிலை தெரியவில்லை."),
    UNCERTAIN("Road or direction uncertain.", "சாலை அல்லது பயணத் திசை உறுதியாகத் தெரியவில்லை."),
    LIMITED("Insufficient traffic evidence.", "போக்குவரத்து பற்றிய தகவல் போதவில்லை."),
    POSSIBLE("Possible queue on this route. Unconfirmed.", "இந்த வழியில் வாகன நெரிசல் இருக்கலாம். உறுதி செய்யப்படவில்லை.")
}

data class Traffic(val observed: Long, val expiry: Long, val possibleDirection: Int = 0,
                   val sourceAt:Long=observed, val fixCount:Int=0,
                   val speedCount:Int=0, val medianKph:Double?=null)
fun notice(paused: Boolean, connected: Boolean, traffic: Traffic?, direction: Int?, now: Long): Notice =
    when {
        paused -> Notice.PAUSED
        !connected -> Notice.OFFLINE
        traffic == null -> Notice.MISSING
        now !in traffic.observed until traffic.expiry || traffic.expiry - traffic.observed !in 1L..60L -> Notice.EXPIRED
        direction != 1 && direction != -1 -> Notice.UNCERTAIN
        traffic.possibleDirection == direction -> Notice.POSSIBLE
        else -> Notice.LIMITED
    }

class SpeechGate {
    private var previous: Notice? = null
    private var last = Long.MIN_VALUE
    fun retryDelay(value: Notice, now: Long): Long =
        if (value == Notice.POSSIBLE && previous != null && previous != value)
            (15000L - (now-last)).coerceAtLeast(0L)
        else 0L

    fun accept(value: Notice, now: Long, expires: Long, muted: Boolean, focus: Boolean): Boolean {
        if (muted || !focus || expires <= now || previous == value) return false
        // Never suppress a loss of evidence behind a recent positive cue.
        if (retryDelay(value, now) > 0) return false
        previous = value
        last = now
        return true
    }
}


internal fun Notice.spoken(tamil:Boolean, introduceReplay:Boolean):String {
    val phrase=if(tamil) this.tamil else english
    if(!introduceReplay || this !in setOf(Notice.DEMO_ONCOMING,Notice.DEMO_REAR,Notice.DEMO_AHEAD)) return phrase
    if(this==Notice.DEMO_ONCOMING && !tamil) return "Demo, oncoming."
    return (if(tamil) "மாதிரி. " else "Demo, ")+phrase
}
