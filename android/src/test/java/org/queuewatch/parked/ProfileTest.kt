package org.queuewatch.parked

import org.junit.Assert.*
import org.junit.Test

class ProfileTest {
    @Test fun missingAccuracyAndMockSourcesCannotQualify() {
        assertEquals(Band.WEAK, locationQuality(true, 5f))
        for (value in listOf(null, -1f, 35.01f, Float.NaN, Float.POSITIVE_INFINITY))
            assertEquals(Band.WEAK, locationQuality(false, value))
        assertEquals(Band.READY, locationQuality(false, 35f))
    }

    @Test fun severeHeatInvalidatesFeatures() {
        for (status in listOf(-1, 3, 4, 5, 6, 7)) {
            val profile = Profile(location = Band.READY, thermal = thermalQuality(status))
            assertEquals(Mode.PAUSED, profile.mode)
        }
    }

    @Test fun freshnessExpiresAndRejectsFuture() {
        val sample = Reading(Band.READY, 2000)
        assertEquals(Band.READY, sample.at(4000, 2000))
        assertEquals(Band.STALE, sample.at(4001, 2000))
        assertEquals(Band.STALE, sample.at(1999, 2000))
    }

    @Test fun onlyFreshLocationAndKnownThermalsEnableLocationCheck() {
        for (loc in Band.entries) for (heat in Band.entries) for (mount in Mount.entries) {
            val p = Profile(loc, Band.READY, Band.READY, Band.READY, Band.READY, heat, mount)
            assertFalse(p.vehicleBraking)
            assertEquals(heat in setOf(Band.READY, Band.WARM) && loc == Band.READY,
                p.mode == Mode.LOCATION_CHECK)
            if (heat == Band.HOT) assertEquals(Mode.PAUSED, p.mode)
        }
    }

    @Test fun revocationAndStaleReadingsFallBack() {
        val p = Profile(location = Band.READY, thermal = Band.READY)
        for (b in listOf(Band.DENIED, Band.OFF, Band.STALE, Band.WEAK, Band.NO_SAMPLE))
            assertEquals(Mode.PHONE_ONLY, p.copy(location = b).mode)
    }
}
