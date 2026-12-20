package org.queuewatch.parked

import org.junit.Assert.*
import org.junit.Test

class BusEvidenceTest {
    private val road=listOf(0.0 to 0.0, .03 to 0.0)
    private val bus=BusFix(990,.01,0.0,10.0,90.0)

    @Test fun oneVotePerVehicleAndZeroDiffersFromMissing() {
        val b=BusBatch()
        b.add("a",bus,1000)
        b.add("a",bus,1000)
        b.add("a",bus.copy(time=980,speed=50.0),1000)
        b.add("b",bus.copy(speed=0.0,bearing=0.0),1000)
        b.add("c",bus.copy(speed=null),1000)
        val t=b.summarize(999,1000,road)!!
        assertEquals(3,t.fixCount)
        assertEquals(2,t.speedCount)
        assertEquals(18.0,t.medianKph!!,0.001)
        assertEquals(0,t.possibleDirection)
        assertEquals(Notice.LIMITED,notice(false,true,t,1,1000))
        assertEquals(Notice.EXPIRED,notice(false,true,t,1,1060))
    }

    @Test fun staleFutureAndEmptySamplesAreDistinct() {
        val b=BusBatch()
        b.add("old",bus.copy(time=939),1000)
        b.add("future",bus.copy(time=1001),1000)
        b.add(" ",bus,1000)
        assertNull(b.summarize(939,1000,road))
        assertNull(b.summarize(1001,1000,road))
        val empty=b.summarize(940,1000,road)!!
        assertEquals(0,empty.fixCount)
        assertNull(empty.medianKph)
        b.add("a",bus.copy(time=940,speed=null),1000)
        val t=b.summarize(1000,1000,road)!!
        assertEquals(1,t.fixCount)
        assertNull(t.medianKph)
        assertEquals(0,b.summarize(1000,1001,road)!!.fixCount)
    }

    @Test fun filterConflictsCrossingsAndNewerOffRoadFixes() {
        val b=BusBatch()
        b.add("a",bus,1000)
        b.add("a",bus.copy(speed=3.0),1000)
        b.add("b",bus,1000)
        b.add("b",bus.copy(time=991,lat=.0002),1000)
        b.add("c",bus.copy(bearing=0.0),1000)
        b.add("d",bus.copy(bearing=270.0,speed=0.0),1000)
        val t=b.summarize(999,1000,road)!!
        assertEquals(1,t.fixCount)
        assertEquals(0.0,t.medianKph!!,0.0)
    }
}
