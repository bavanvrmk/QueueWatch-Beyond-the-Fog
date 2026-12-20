package org.queuewatch.parked

import org.junit.Assert.*
import org.junit.Test

class PlannerTest {
    private val p = Profile(Band.DENIED, Band.READY, Band.READY, Band.READY, Band.DENIED, Band.READY)
    private val flags = p.flags()!!

    @Test fun wireIsClosed() {
        assertEquals("""{"v":1,"location":false,"camera":true,"motion":true,"playback":false}""", flags.wire())
    }

    @Test fun discardUntrustedContent() {
        for (text in listOf("", "camera,", "camera,radar", "camera,camera", "road clear", "turn",
                "camera\n", "location", "summary,motion", "camera,motion,playback", "brake"))
            assertNull(validatePlan(flags, 0, text, p, 200))
        assertEquals(listOf(Card.CAMERA), validatePlan(flags, 0, "camera,location", p, 1)?.cards)
        assertFalse(p.vehicleBraking)
    }

    @Test fun invalidation() {
        val result = validatePlan(flags, 0, "motion", p, 100)!!
        assertNull(validatePlan(flags, 0, "motion", p, 12001))
        assertFalse(result.current(p, 15001))
        for (changed in listOf(p.copy(camera = Band.STALE), p.copy(mount = Mount.UNSTEADY),
                p.copy(thermal = Band.HOT), p.copy(rotation = Band.WEAK), Profile())) {
            assertFalse(result.current(changed, 200))
            assertNull(validatePlan(flags, 0, "motion", changed, 100))
        }
    }
}
