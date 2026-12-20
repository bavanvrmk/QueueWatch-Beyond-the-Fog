package org.queuewatch.parked

import java.io.File
import org.junit.Assert.*
import org.junit.Test

class HighwayTest {
    private val roads=File("src/main/assets/roads.txt").readLines().map(Road::parse)
    private val match=RoadMatch(roads)
    private fun sample(r:Road,t:Long,turn:Int=0,speed:Float=10f,error:Float=4f,accuracy:Float=5f) {
        val (x,y)=r.points.first()
        val course=(r.axis.project(x,y,20.0)!!.heading+360+turn)%360
        match.update(x,y,accuracy,t,t,course.toFloat(),error,speed)
    }

    @Test fun eachRoadRequiresDistinctFixesAndExpires() {
        assertEquals(5,roads.size)
        for(r in roads) {
            sample(r,1000)
            sample(r,1000)
            assertNull(match.position(1000))
            sample(r,3000)
            assertEquals(r.id,match.current(3000)?.id)
            assertEquals(1,match.position(3000)?.dir)
            assertNull(match.position(13001))
            assertTrue(r.network.path.isNotBlank())
            match.clear()
        }
    }

    @Test fun ambiguousDirectionDoesNotGuess() {
        val r=roads.first()
        sample(r,1000,180)
        sample(r,2000,180)
        assertEquals(-1,match.position(2000)?.dir)
        sample(r,3000)
        assertNull(match.position(3000)!!.dir)
        sample(r,4000,speed=0f)
        assertNull(match.position(4000)!!.dir)
        sample(r,5000,error=35f)
        sample(r,6000,90)
        assertNull(match.position(6000)!!.dir)
    }

    @Test fun newRoadWeakAndOffRoadClearMatch() {
        sample(roads.first(),1000)
        sample(roads.first(),2000)
        sample(roads.last(),3000)
        assertNull(match.current(3000))
        sample(roads.last(),4000)
        assertEquals(roads.last(),match.current(4000))
        sample(roads.last(),5000,accuracy=21f)
        assertNull(match.current(5000))
        match.update(0.0,0.0,2f,6000,6000)
        assertNull(match.current(6000))
    }

    @Test fun movingWindowExcludesOppositeBehindUncertainAndExpired() {
        val r=roads.first()
        fun view(m:Double,d:Int)=TrafficView(r,d,HighwayFix(r,m,5.0,d))
        val v=view(1000.0,1)
        assertFalse(v.includes(1025.0,1))
        assertTrue(v.includes(6000.0,1))
        assertFalse(v.includes(6000.1,1))
        val w=BusWindow(99,100,listOf(BusPoint(1200.0,1,30.0,99),
            BusPoint(1400.0,-1,50.0,99),BusPoint(1500.0,null,80.0,99),
            BusPoint(900.0,1,90.0,99),BusPoint(1500.0,1,20.0,40)))
        assertEquals(30.0,w.summary(101,v)!!.medianKph)
        assertEquals(0,w.summary(101,view(1300.0,1))!!.fixCount)
        assertEquals(50.0,w.summary(101,view(1600.0,-1))!!.medianKph)
        assertNull(w.summary(160,v))
        assertNull(BusWindow(41,100,emptyList()).summary(102,v))
    }

    @Test fun bothDirectionsStopAtTheSectionBoundaryEvenInPreview() {
        for (r in roads) for (dir in listOf(-1, 1)) {
            val end = if (dir == 1) r.axis.length else 0.0
            val near = HighwayFix(r, end - dir * 100.0, 5.0, dir)
            val moving = TrafficView(r, dir, near)
            val preview = TrafficView(r, dir, null)
            assertEquals(100.0, moving.aheadMetres, 0.001)
            for (view in listOf(moving, preview)) {
                assertTrue(view.includes(end, dir))
                assertFalse(view.includes(end, -dir))
                assertFalse(view.includes(end + dir, dir))
                assertFalse(view.includes(Double.NaN, dir))
            }
            assertFalse(TrafficView(r, dir, near.copy(metres = end)).includes(end, dir))
        }
    }
}
