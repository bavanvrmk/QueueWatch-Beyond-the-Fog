package org.queuewatch.parked

import kotlin.math.abs

// Parked compatibility study only. Inputs must share elapsed realtime and SI units.
// Stateless so no previous vehicle reading can survive a disconnect.
internal data class SpeedSample(val rawMps: Double, val elapsedMs: Long, val reliable: Boolean)
internal data class VehicleHost(val api: Int, val eligible: Boolean, val permitted: Boolean)
internal enum class Comparison { PHONE_ONLY, DISAGREEMENT, CONSISTENT }

internal fun compareSpeed(
    host: VehicleHost?, car: SpeedSample?, gnss: SpeedSample?, now: Long
): Comparison {
    if (host == null || host.api < 3 || !host.eligible || !host.permitted ||
        car == null || gnss == null) return Comparison.PHONE_ONLY
    for (v in listOf(car, gnss)) {
        if (!v.reliable || v.rawMps !in 0.0..100.0 || v.elapsedMs !in 0L..now ||
            now - v.elapsedMs > 2000) return Comparison.PHONE_ONLY
    }
    if (abs(car.elapsedMs - gnss.elapsedMs) > 500) return Comparison.PHONE_ONLY
    return if (abs(car.rawMps - gnss.rawMps) > 2.0) Comparison.DISAGREEMENT
    else Comparison.CONSISTENT
}
