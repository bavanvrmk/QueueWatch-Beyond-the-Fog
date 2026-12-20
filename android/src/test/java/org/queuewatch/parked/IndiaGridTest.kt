package org.queuewatch.parked

import org.junit.Assert.*
import org.junit.Test
import java.io.File
import java.nio.ByteBuffer

class IndiaGridTest {
    private fun load(source:String)=RoadGrid(ByteBuffer.wrap(File("src/main/assets/$source.qwr").readBytes()),source)

    @Test fun realPublicMapVerticesAcrossIndia() {
        val grid=load("osm")
        val gov=load("india")
        assertEquals(1330,(grid.labels+gov.labels).distinct().size)
        assertEquals(40922,grid.sections+gov.sections)
        for((name,x,y) in listOf(
            Triple("SH 1",75.260880,14.334640),Triple("NH 1",74.364930,34.207583),
            Triple("NH 48",75.738198,26.961506),Triple("NH 66",74.597101,13.924841),
            Triple("NH 27",92.921006,26.014972),Triple("NH 16",85.150526,19.651899),
            Triple("NH 44",75.127781,32.883665),Triple("NE 4",76.209629,25.467905))) {
            assertTrue(name,grid.near(x,y).any { it.highway==name && it.axis.project(x,y,0.5)!=null })
        }
        assertTrue(gov.near(76.824610,34.299440).any { it.highway=="NH 1" })
        assertTrue(grid.near(0.0,0.0).isEmpty())
    }

    @Test fun indexedMatchCannotEnterPrivateReportOrBusFeed() {
        val grid=load("osm")
        val m=RoadMatch(emptyList(),listOf(grid::near))
        for(t in listOf(1000L,2000L)) m.update(92.921006,26.014972,3f,t,t)
        assertEquals("NH 27",m.position(2000)?.road?.highway)
        assertTrue(m.position(2000)!!.road.indexed)
        assertNull(m.current(2000))
        assertNull(m.position(13001))
    }

    @Test fun nearbyReportsExpireAndNeverCountBehind() {
        val road=File("src/main/assets/roads.txt").readLines().map(Road::parse).first()
        val view=TrafficView(road,1,HighwayFix(road,500.0,5.0,1))
        fun item(m:Double,end:Long):Bulletin {
            val p=road.axis.point(m)
            return Bulletin(p.first,p.second,1L,end)
        }
        val data=Bulletins(1000,listOf(item(100.0,5000),item(800.0,5000),item(900.0,1000)))
        assertEquals(1,data.count(view,1000))
        assertNull(data.count(view,999))
        assertNull(data.count(view,2801))
        assertEquals("hyderabad",view.region()?.id)
        assertEquals(750.0,view.slice()!!.start,0.01)
        assertEquals(5500.0,view.slice()!!.end,0.01)
        val rev=TrafficView(road,-1,HighwayFix(road,6200.0,5.0,-1))
        assertEquals(6000.0,rev.slice()!!.start,0.01)
        assertEquals(1200.0,rev.slice()!!.end,0.01)
        assertNull(TrafficView(road,-1,HighwayFix(road,100.0,5.0,-1)).slice())
    }
}
