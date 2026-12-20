package org.queuewatch.parked

import org.junit.Assert.*
import org.junit.Test

class ProfileTest {
    @Test fun agesShowOnlyCurrentSuccessfulChecks() {
        val ok = Reading(Band.READY, 500L)
        assertEquals(0L,ok.ageSeconds(500, CAMERA_TTL_MS))
        assertEquals(8L,ok.ageSeconds(8900, CAMERA_TTL_MS))
        assertEquals(30L,ok.ageSeconds(30500, CAMERA_TTL_MS))
        assertNull(ok.ageSeconds(30501, CAMERA_TTL_MS))
        assertNull(ok.ageSeconds(15501, LOCATION_TTL_MS))
        assertNull(ok.ageSeconds(499, CAMERA_TTL_MS))
        assertNull(Reading(Band.READY).ageSeconds(500, CAMERA_TTL_MS))
        assertNull(Reading(Band.WEAK,500).ageSeconds(500, LOCATION_TTL_MS))
        val p = Profile(thermal=Band.READY,camera=Band.READY)
        assertEquals(p.flags(),p.copy(cameraAge=3L).flags())
        assertEquals(p.report(),p.copy(cameraAge=3L).report())
    }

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
