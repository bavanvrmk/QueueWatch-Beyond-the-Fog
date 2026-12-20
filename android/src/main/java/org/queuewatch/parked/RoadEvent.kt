package org.queuewatch.parked


data class Road(val id: String, val label: String, val points: List<Pair<Double, Double>>) {
    companion object {
        fun parse(line: String): Road {
            val fields = line.split('|')
            return Road(fields[0], fields[1], fields.drop(2).map {
                it.substringBefore(',').toDouble() to it.substringAfter(',').toDouble()
            })
        }
    }

    val axis by lazy { RoadAxis(points) }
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
