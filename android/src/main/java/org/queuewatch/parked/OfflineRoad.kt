package org.queuewatch.parked

import android.content.Context
import org.json.JSONObject
import java.security.MessageDigest
import java.time.Instant
import kotlin.math.*

class OfflineRoad private constructor(val expires: Long, val from: Long, val bends: Int, val metres: Int,
                                      private val points: List<Pair<Double, Double>>) {
    companion object {
        fun load(context: Context): OfflineRoad? = runCatching {
            val bytes = context.assets.open("nh65.json").use { it.readBytes() }
            val digest = MessageDigest.getInstance("SHA-256").digest(bytes)
                .joinToString("") { "%02x".format(it) }
            require(digest == ROAD_SHA256)
            val data = JSONObject(String(bytes, Charsets.UTF_8))
            val line = data.getJSONArray("xy")
            OfflineRoad(Instant.parse(data.getString("expires")).epochSecond,
                Instant.parse(data.getString("validFrom")).epochSecond, data.getJSONArray("bends").length(),data.getInt("length"),
                List(line.length()) { i -> line.getJSONArray(i).let { it.getDouble(0) to it.getDouble(1) } })
        }.getOrNull()
    }

    val geometry: List<Pair<Double, Double>> get() = points

    fun valid(now: Long) = now in from until expires

    // Only return a direction when every plausible nearby edge agrees.
    fun direction(lon: Double, lat: Double, accuracy: Float, heading: Float, error: Float): Int? {
        if (lon !in -180.0..180.0 || lat !in -90.0..90.0 ||
            accuracy !in 0f..15f || heading !in 0f..360f || heading == 360f || error !in 0f..20f) return null
        val scale = 111195 * cos(Math.toRadians(lat))
        var best = Double.POSITIVE_INFINITY
        var matched: Int? = null
        for ((a,b) in points.zipWithNext()) {
            val x = (a.first-lon)*scale
            val y = (a.second-lat)*111195
            val u = (b.first-a.first)*scale
            val v = (b.second-a.second)*111195
            if (u*u+v*v < 0.01) continue
            val t = (-(x*u+y*v)/(u*u+v*v)).coerceIn(0.0,1.0)
            val offset = hypot(x+t*u,y+t*v)
            if (offset > 20+accuracy) continue
            best = min(best,offset)
            val angle = abs((Math.toDegrees(atan2(u,v))-heading+900)%360-180)
            val direction = when {
                angle+error<=40 -> 1
                180-angle+error<=40 -> -1
                else -> return null
            }
            if (matched != null && matched != direction) return null
            matched = direction
        }
        return matched?.takeIf { best+accuracy <= 20 }
    }
}
