package org.queuewatch.parked

import kotlin.math.*

data class Road(val id: String, val label: String, val points: List<Pair<Double, Double>>) {
    companion object {
        fun parse(line: String): Road {
            val fields = line.split('|')
            return Road(fields[0], fields[1], fields.drop(2).map {
                it.substringBefore(',').toDouble() to it.substringAfter(',').toDouble()
            })
        }
    }

    // Local equirectangular projection onto the closest centerline segment.
    fun near(lon: Double, lat: Double, uncertainty: Float): Boolean {
        val scale = 111195 * cos(Math.toRadians(lat))
        for (i in 1 until points.size) {
            val (ax, ay) = points[i - 1]
            val (bx, by) = points[i]
            val x = (ax - lon) * scale
            val y = (ay - lat) * 111195
            val dx = (bx - ax) * scale
            val dy = (by - ay) * 111195
            val length2 = dx * dx + dy * dy
            if (length2 == 0.0) continue
            val t = (-(x * dx + y * dy) / length2).coerceIn(0.0, 1.0)
            if (hypot(x + t * dx, y + t * dy) + uncertainty <= 35.0) return true
        }
        return false
    }
}

class RoadMatch(private val roads: List<Road>) {
    private var previous: Road? = null
    private var last = -1L
    private var confirmed: Road? = null

    fun clear() {
        previous = null
        confirmed = null
        last = -1
    }

    fun update(lon: Double, lat: Double, accuracy: Float, at: Long, now: Long) {
        if (accuracy !in 0.1f..20f || now - at !in 0L..10000L) return clear()
        if (at <= last) return
        val road = roads.filter { it.near(lon, lat, accuracy) }.singleOrNull()
        confirmed = if (road == previous && at - last <= 10000) road else null
        previous = road
        last = at
    }

    fun current(now: Long) = confirmed?.takeIf { now - last in 0L..10000L }
}

enum class EventKind(val wire: String, val label: String) {
    CHECK("stationary_check", "Private sensor check"),
    VISIBILITY("low_visibility", "Reduced visibility"),
    WATER("water", "Standing water"),
    DEBRIS("debris", "Road debris")
}

data class RoadEvent(val kind: EventKind, val road: Road?, val fix: String) {
    fun wire(window: Long): String {
        val id = road?.id ?: "none"
        return """{"v":1,"consent":true,"window":$window,"road":"$id","kind":"${kind.wire}","fix":"$fix"}"""
    }
}

fun observation(kind: EventKind, profile: Profile, steady: Boolean, road: Road?): RoadEvent? {
    if (profile.moving || !steady || profile.thermal != Band.READY || profile.mount != Mount.UNVERIFIED ||
        profile.acceleration != Band.READY || profile.rotation != Band.READY) return null
    val quality = when (profile.location) {
        Band.READY -> "good"
        Band.WEAK, Band.STALE -> "limited"
        else -> "absent"
    }
    if (kind == EventKind.CHECK) return RoadEvent(kind, null, quality)
    if (quality != "good" || road == null) return null
    return RoadEvent(kind, road, quality)
}
