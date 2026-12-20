package org.queuewatch.parked

import java.io.File
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class DriverViewTest {
    private val replay=PhoneReplay(File("src/main/assets/parked-replay.json").readText())
    private fun slots(tick:Int,age:Long=0,relay:Boolean=false,playing:Boolean=true):org.json.JSONArray {
        val sample=requireNotNull(DemoPreview{}.receive(replay.packet(tick,10000),10000))
        val scene=driverScene(sample,replay,10000+age,15000,tick,relay,playing,true)
        return JSONObject(scene.json).getJSONArray("slots")
    }
    @Test fun mirrorAndFrontContactsFollowTheReplay(){
        val first=IntArray(3){-1}
        for(t in 0..replay.last){
            val s=slots(t)
            for(i in 0..2){
                val row=s.optJSONObject(i) ?: continue
                if(row.getBoolean("alert") && first[i]<0) first[i]=t
                assertTrue(row.getInt("gap")>=0)
            }
        }
        assertArrayEquals(intArrayOf(18,10,5),first)
        assertEquals(58,slots(10).getJSONObject(1).getInt("gap"))
        assertTrue(slots(17).isNull(2))
        assertFalse(slots(60).getJSONObject(1).getBoolean("alert"))
    }
    @Test fun noStaleOrPredictedRelayReadings(){
        val expired=slots(10,2000)
        assertTrue((0..2).all { expired.isNull(it) })
        for(sample in listOf(slots(10,relay=true),slots(10,playing=false))){
            val rear=sample.getJSONObject(1)
            assertEquals(rear.getInt("gap"),rear.getInt("next"))
        }
        assertEquals(54,slots(10).getJSONObject(1).getInt("next"))
    }
    @Test fun distanceClipOnlyForTheExactGap(){
        assertEquals(R.raw.driver_hundred,demoRecording(Notice.DEMO_AHEAD,false,100))
        assertEquals(R.raw.driver_ahead,demoRecording(Notice.DEMO_AHEAD,false,94))
        assertNull(demoRecording(Notice.CAMERA_VEHICLE,false,100))
        assertEquals(R.raw.driver_intro,demoRecording(Notice.DEMO_ONCOMING,true,210))
    }
}
