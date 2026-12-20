package org.queuewatch.parked

import org.junit.Assert.*
import org.junit.Test
import java.io.File

class RoadEventTest {
    private val roads = File("src/main/assets/roads.txt").readLines().map(Road::parse)
    private val p = Profile(Band.READY, Band.DENIED, Band.READY, Band.READY, Band.DENIED, Band.READY)

    @Test fun centerlineRequiresTwoUpdatesAndResetsOnWeakFix() {
        assertEquals(5, roads.size)
        for (road in roads) {
            val (x,y) = road.points[0]
            val m = RoadMatch(roads)
            m.update(x,y,10f,1000,1000)
            m.update(x,y,10f,1000,1000)
            assertNull(m.current(1000))
            m.update(x,y,10f,3000,3000)
            assertEquals(road, m.current(3000))
            assertNull(m.current(13001))
            m.update(x,y,26f,4000,4000)
            assertNull(m.current(4000))
        }
    }

    @Test fun neverSendCoordinatesOrRoadOnCheck() {
        val check = observation(EventKind.CHECK, p, true, roads.first())!!
        assertEquals("""{"v":1,"consent":true,"window":9,"road":"none","kind":"stationary_check","fix":"good"}""",
            check.wire(9))
        assertNull(observation(EventKind.CHECK, p, false, null))
        assertNull(observation(EventKind.DEBRIS, p, true, null))
        assertNotNull(observation(EventKind.DEBRIS, p, true, roads.first()))
        for (fix in Band.entries.filter { it != Band.READY })
            assertNull(observation(EventKind.DEBRIS, p.copy(location=fix), true, roads.first()))
    }
}
