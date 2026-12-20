package org.queuewatch.parked

import java.io.File
import java.nio.ByteBuffer
import org.junit.Test
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue

class PoliceLiveTest {
    @Test fun publicCityReads() {
        assumeTrue(System.getenv("QW_LIVE_POLICE")=="1")
        val grid=RoadGrid(ByteBuffer.wrap(File("src/main/assets/osm.qwr").readBytes()),"osm")
        var usable=0
        for(city in cities) {
            val batch=try { readPolice(city) } catch(it:Exception) {
                println("${city.id} unavailable ${it.javaClass.simpleName}")
                continue
            }
            val now=System.currentTimeMillis()/1000
            val active=batch.items.filter { now in it.start until it.end }
            val near=active.count { item ->
                grid.near(item.lon,item.lat).any { road ->
                    (batch.count(TrafficView(road,1,null),now) ?: 0)>0 &&
                        road.axis.project(item.lon,item.lat,175.0)!=null
                }
            }
            if(now-batch.updated in 0L..1800L) usable++
            println("${city.id} age=${now-batch.updated}s points=${active.size} nearby=$near")
        }
        assertTrue(usable>0)
    }
}
