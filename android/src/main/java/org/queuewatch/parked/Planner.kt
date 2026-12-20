package org.queuewatch.parked

enum class Card(val wire: String, val title: String, val note: String) {
    LOCATION("location", "Location", "Review the latest fix status. It cannot identify a lane."),
    CAMERA("camera", "Rear camera", "A frame arrived. Visibility has not been measured."),
    MOTION("motion", "Motion", "Both sensors responded. Mounting is unverified."),
    PLAYBACK("playback", "Playback", "Silent output advanced. Audibility is untested."),
    SUMMARY("summary", "Phone summary", "Review unavailable or expired checks below.")
}

// Wire format has exactly four booleans. No identifiers, timestamps or measurements.
data class Flags(val location: Boolean, val camera: Boolean, val motion: Boolean, val playback: Boolean) {
    fun wire() = """{"v":1,"location":$location,"camera":$camera,"motion":$motion,"playback":$playback}"""
    fun supports(card: Card) = when (card) {
        Card.LOCATION -> location
        Card.CAMERA -> camera
        Card.MOTION -> motion
        Card.PLAYBACK -> playback
        Card.SUMMARY -> true
    }
}

fun Profile.flags(): Flags? {
    if (moving || thermal != Band.READY || mode == Mode.PAUSED || mount != Mount.UNVERIFIED) return null
    return Flags(location == Band.READY, camera == Band.READY,
        acceleration == Band.READY && rotation == Band.READY, playback == Band.READY)
}

data class Proposal(val flags: Flags, val started: Long, val cards: List<Card>) {
    fun current(profile: Profile, now: Long) =
        now - started in 0L..15000L && flags == profile.flags() && cards.all(flags::supports)
}

// Reject the entire wire response on any unrecognised token. Never render remote text.
fun validatePlan(sent: Flags, started: Long, reply: String, profile: Profile, now: Long): Proposal? {
    if (now - started !in 0L..12000L || profile.flags() != sent || reply.length > 32) return null
    val items = reply.split(',').map { id -> Card.entries.find { it.wire == id } ?: return null }
    if (items.size !in 1..2 || items.distinct() != items ||
        (Card.SUMMARY in items && items.size > 1)) return null
    val accepted = items.filter(sent::supports)
    return if (accepted.isEmpty()) null else Proposal(sent, started, accepted)
}
