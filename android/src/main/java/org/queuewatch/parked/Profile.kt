package org.queuewatch.parked

enum class Band {
    UNTESTED, ABSENT, DENIED, OFF, CHECKING, NO_SAMPLE, STALE, WEAK, READY, WARM, HOT
}
enum class Mode { PAUSED, PHONE_ONLY, LOCATION_CHECK }
enum class Mount { UNVERIFIED, UNSTEADY }

fun locationQuality(mock: Boolean, accuracy: Float?) =
    if (!mock && accuracy != null && accuracy in 0f..35f) Band.READY else Band.WEAK

fun thermalQuality(status: Int) = when (status) {
    0 -> Band.READY
    1, 2 -> Band.WARM
    in 3..6 -> Band.HOT
    else -> Band.UNTESTED
}

data class Reading(val band: Band = Band.UNTESTED, val time: Long? = null) {
    fun at(now: Long, ttl: Long): Band {
        if (time == null) return band
        return if (now - time in 0..ttl) band else Band.STALE
    }
}

const val CAMERA_TTL_MS = 30_000L
const val LOCATION_TTL_MS = 15_000L

// Age is local to the current check and never included in review flags or reports.
fun Reading.ageSeconds(now: Long, ttl: Long): Long? {
    val stamp = time ?: return null
    if (stamp < 0 || at(now,ttl) != Band.READY) return null
    return (now - stamp) / 1000L
}

data class Profile(
    val location: Band = Band.UNTESTED,
    val camera: Band = Band.UNTESTED,
    val acceleration: Band = Band.UNTESTED,
    val rotation: Band = Band.UNTESTED,
    val playback: Band = Band.UNTESTED,
    val thermal: Band = Band.UNTESTED,
    val mount: Mount = Mount.UNVERIFIED,
    val moving: Boolean = false,
    val highway: HighwayFix? = null,
    val matchHint: String = "Waiting for two accurate fixes.",
    val detail: Detail = Detail.UNKNOWN,
    val cameraStartHeat: Band = Band.UNTESTED,
    val analysisMicros: Long? = null,
    val cameraAge: Long? = null,
    val locationAge: Long? = null
) {
    val version = 1
    val mode = when {
        thermal !in setOf(Band.READY, Band.WARM) -> Mode.PAUSED
        location == Band.READY -> Mode.LOCATION_CHECK
        else -> Mode.PHONE_ONLY
    }
    // No validated vehicle mount or calibration source exists in the phone-only build.
    val vehicleBraking = false
    fun report() = "v$version $mode loc=$location cam=$camera accel=$acceleration " +
        "gyro=$rotation output=$playback thermal=$thermal mount=$mount braking=$vehicleBraking"
}

// A later quiet interval cannot repair the one frame from an earlier moving mount.
class FrameGuard {
    private var invalid = false
    fun reset() { invalid = false }
    fun invalidate() { invalid = true }
    fun read(detail: Detail, acceleration: Band, rotation: Band) = when {
        invalid -> Detail.MOTION
        acceleration != Band.READY || rotation != Band.READY -> Detail.UNKNOWN
        else -> detail
    }
}
