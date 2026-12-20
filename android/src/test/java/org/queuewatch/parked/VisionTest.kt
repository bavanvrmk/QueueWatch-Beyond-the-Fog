package org.queuewatch.parked

import org.junit.Assert.*
import org.junit.Test
import java.io.File


class VisionTest {
    private val car=BoxHit("Car",.9f,.1f,.3f,.4f,.5f)
    @Test fun tracksRequireThreeConsecutiveRecentHits(){
        val tracker=Tracker()
        repeat(2){ assertTrue(tracker.update(200L*it,listOf(car),.8).tracks.isEmpty()) }
        val first=tracker.update(400,listOf(car.copy(l=.13f)),.81)
        assertTrue(first.fog)
        assertEquals(1,first.tracks.single().id)
        val next=tracker.update(600,listOf(car,car.copy(l=.11f)),null)
        assertEquals(1,next.tracks.size)
        assertFalse(next.fog)
        val stale=tracker.update(2000,listOf(car),.9)
        assertTrue(stale.tracks.isEmpty())
        assertFalse(stale.fog)
    }
    @Test fun multipleClassesAndLoss(){
        val t=Tracker()
        val hits=listOf(car,car.copy(kind="Truck"),car.copy(l=.6f,r=.8f))
        repeat(2){ t.update(it*100L,hits,null) }
        assertEquals(3,t.update(200,hits.reversed(),null).tracks.map { it.id }.distinct().size)
        assertTrue(t.update(300,listOf(car.copy(score=.2f)),null).tracks.isEmpty())
        assertTrue(t.update(400,hits,null).tracks.isEmpty())
    }
    @Test fun replayIntroductionOnlyOnFirstCue(){
        val cues=listOf(Notice.DEMO_ONCOMING,Notice.DEMO_REAR,Notice.DEMO_AHEAD)
        val phrases=cues.mapIndexed { i,n -> n.spoken(false,i==0) }
        assertEquals(listOf("Demo, oncoming.","Closing from behind.","Slower vehicle ahead."),phrases)
        assertFalse(Notice.CAMERA_FOG.spoken(false,true).contains("Demo"))
        assertFalse(Notice.DEMO_REAR.spoken(true,false).contains("மாதிரி"))
    }
    @Test fun noClaimFromBlankOrInvalid(){
        for(y in listOf(0,32,128,255)) assertNull(fogScore(IntArray(3072){y}))
        assertNull(fogScore(IntArray(16)))
    }
    @Test fun validationImages(){
        val dir=System.getenv("QUEUEWATCH_VALIDATION") ?: return org.junit.Assume.assumeTrue(false)
        val files=File(dir,"samples.txt").readLines()
        assertEquals(58,files.distinct().size)
        val rows=files.groupBy { it.substringBefore("-") }

        for((label,names) in rows){
            val scores=names.map { name ->
                val data=File(dir,name+".y").readBytes()
                require(data.size==3072)
                fogScore(IntArray(3072){ data[it].toInt() and 255 })
            }
            println("FOGTEST "+label+" n="+names.size+" positive="+scores.count { it!=null && it>=.75 }+" abstain="+scores.count { it==null })
        }
    }
}
