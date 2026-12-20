package org.queuewatch.parked

import java.io.File
import org.junit.Assert.*
import org.junit.Test

class HighwaySceneTest {
    private val road=File("src/main/assets/roads.txt").readLines().map(Road::parse).first()
    private fun view(m:Double,dir:Int,course:Int?=dir)=TrafficView(road,dir,HighwayFix(road,m,5.0,course))
    private fun bus(m:Double,dir:Int?=1,time:Long=99)=BusPoint(m,dir,40.0,time)

    @Test fun livePositionsFollowPhoneWithoutPredictingBusMotion() {
        val window=BusWindow(99,100,listOf(bus(1500.0),bus(1300.0),bus(5100.0),bus(5800.0),
            bus(1020.0),bus(900.0),bus(1100.0,-1),bus(1200.0,null),bus(6001.0),bus(1400.0,1,39)))
        assertEquals(listOf(300.0,500.0,4100.0),window.markers(100,view(1000.0,1)).map{it.distance})
        assertEquals(200.0,window.markers(110,view(1100.0,1)).first().distance,0.01)
        assertEquals(200.0,window.markers(115,view(1100.0,1)).first().distance,0.01)
        assertEquals(400.0,window.markers(115,view(1500.0,-1)).single().distance,0.01)
        assertTrue(window.markers(160,view(1100.0,1)).isEmpty())
        assertTrue(window.markers(99,view(1100.0,1)).isEmpty())
        assertTrue(window.markers(110,view(1100.0,1,null)).isEmpty())
    }

    @Test fun previewUsesSelectedEndpointAndOldBusReportsDisappearIndividually() {
        val window=BusWindow(100,100,listOf(bus(500.0,1,45),bus(600.0,1,99),bus(750.0,-1)))
        assertEquals(600.0,window.markers(106,TrafficView(road,1,null)).single().distance,0.01)
        assertEquals(road.axis.length-750,window.markers(106,TrafficView(road,-1,null)).single().distance,0.01)
    }

    @Test fun nativeReplayUsesAllBrowserTicksAndMatchingAlertThresholds(){
        val replay=PhoneReplay(File("src/main/assets/parked-replay.json").readText())
        val model=DemoPreview {}
        val events=mutableMapOf<String,Int>()
        assertEquals(120,replay.last)
        for(i in 0..replay.last){
            val now=10000L+i*500
            val f=requireNotNull(model.receive(replay.packet(i,now),now))
            assertEquals(5,f.peers.size)
            for(rule in replay.rules){
                assertNull(rule.match(f,now+2000))
                if(rule.match(f,now)!=null) events.putIfAbsent(rule.id,i)
            }
        }
        assertEquals(mapOf("sim-004" to 5,"sim-003" to 10,"sim-002" to 18),events)
    }
}
