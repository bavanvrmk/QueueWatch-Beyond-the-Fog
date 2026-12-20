package org.queuewatch.parked

import java.io.File
import java.net.Socket
import java.net.SocketTimeoutException
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Test

class DemoPreviewTest {
    private val fixture=File("../fixtures/cooperative.json").readText()

    @Test fun replayRequiresConfirmationAndMutesOnExpiryOrMotion(){
        var stops=0
        val model=DemoPreview { stops++ }
        assertTrue(model.muted)
        assertNull(model.frame)
        for(reverse in listOf(false,true)){
            val now=if(reverse) 5000L else 1000L
            val f=model.replay(fixture,now,reverse)!!
            assertEquals(listOf("ahead","behind","oncoming","ahead","behind"),f.peers.map { it.relation })
            assertEquals(listOf(150,100,300,400,250),f.peers.map { it.gap })
            assertEquals(listOf(20.0,30.0,130.0,-20.0,-30.0),f.peers.map { it.closing })
            assertEquals(0L,model.audition(now,true))
            model.confirm(false)
            assertFalse(model.confirmed)
            model.confirm(true)
            assertEquals(8000L,model.audition(now+1,true))
            assertEquals(0L,model.audition(now+2,true))
            model.check(now+20,false)
            assertTrue(model.muted)
            model.confirm(true)
            assertEquals(8000L,model.audition(now+1500,true))
            model.check(now+2000,true)
            assertTrue(model.muted)
            assertNull(model.frame)
        }
        assertEquals(4,stops)
    }

    @Test fun localVoiceSurvivesFixtureExpiryButNeverMotion(){
        val local=DemoPreview(localVoiceCheck=true) {}
        local.replay(fixture,1000)
        local.confirm(true)
        assertEquals(8000L,local.audition(2900,true))
        local.check(3000,true)
        assertNull(local.frame)
        assertFalse(local.muted)
        local.check(3100,false)
        assertTrue(local.muted)
        assertEquals(0L,local.audition(3100,true))
    }

    @Test fun malformedExpiredAndOutOfOrderClearThePreview(){
        val model=DemoPreview {}
        val unknown=JSONArray(fixture).getJSONObject(2).getJSONArray("expected")
        val envelope=JSONObject().put("timestamp",1000L).put("expiresAt",3000L)
            .put("simulated",true).put("results",unknown)
        val raw=envelope.toString()
        assertNull(model.receive(raw,999))
        assertNull(model.receive(raw,3000))
        assertEquals("Unknown",model.receive(raw,1000)!!.peers.single().text())
        assertNull(model.receive(raw,1001))
        assertNull(model.receive("{}",1002))
        model.replay(fixture,4000)
        model.confirm(true)
        model.audition(4000,true)
        assertNull(model.receive(envelope.put("simulated",false).put("timestamp",4500L).put("expiresAt",6500L).toString(),4500))
        assertTrue(model.muted)
        assertFalse(model.confirmed)
    }

    @Test fun malformedNumbersCannotBecomePlausibleReadings() {
        for ((key, value) in listOf("distanceMeters" to 12.5, "distanceMeters" to 4294967300L,
            "closingSpeedKmh" to "20", "expiresAt" to "3000")) {
            val peer = JSONObject().put("vehicleId","sim-002").put("relation","ahead")
                .put("distanceMeters",150).put("closingSpeedKmh",20).put("expiresAt",3000)
                .put(key,value)
            val raw = JSONObject().put("simulated",true).put("timestamp",1000)
                .put("expiresAt",3000).put("results",JSONArray().put(peer))
            assertNull(DemoPreview {}.receive(raw.toString(),1000))
        }
    }

    @Test fun sharedLoopback(){
        assumeTrue(System.getProperty("labTest")=="true")
        val out=File("build/lab35.ndjson")
        out.writeText("")
        fun log(obj:JSONObject){ out.appendText(obj.toString()+"\n") }
        var stops=0
        val model=DemoPreview {stops++}
        var expired=false
        var lost=false
        var unknown=false
        var restored=false
        val deadline=System.currentTimeMillis()+50000
        repeat(2){pass->
            Socket("127.0.0.1",4184).use {socket->
                socket.soTimeout=150
                val reader=socket.getInputStream().bufferedReader()
                assertTrue(JSONObject(reader.readLine()).getBoolean("ready"))
                log(JSONObject().put("ready",pass))
                while(System.currentTimeMillis()<deadline){
                    val line=try{reader.readLine()}catch(_:SocketTimeoutException){
                        if(model.frame!=null){
                            model.check(System.currentTimeMillis(),true)
                            if(model.frame==null){
                                expired=true
                                assertTrue(model.muted && !model.confirmed && stops>0)
                                log(JSONObject().put("expired",true))
                            }
                        }
                        continue
                    } ?: break
                    // Windows JVM wall time can trail the relay by one timer tick.
                    // Wait at most 16 ms for actual time without relaxing the production gate.
                    val ahead = JSONObject(line).optLong("timestamp", 0L) - System.currentTimeMillis()
                    if (ahead in 1L..16L) Thread.sleep(16L)
                    val now=System.currentTimeMillis()
                    val f=model.receive(line,now)
                    if(f==null){
                        assertTrue(model.muted)
                        log(JSONObject().put("unavailable",true))
                        continue
                    }
                    val rows=f.peers.map { it.text() }
                    val presented=System.currentTimeMillis()
                    assertEquals(5,rows.size)
                    if(rows.contains("Unknown"))unknown=true
                    if(pass==1 && lost)restored=true
                    if(model.muted){
                        assertEquals(0L,model.audition(now,true))
                        model.confirm(true)
                        assertTrue(model.audition(now,true)>0)
                    }
                    log(JSONObject().put("stamp",f.timestamp).put("expiry",f.expires)
                        .put("ms",presented-f.timestamp).put("rows",JSONArray(rows))
                        .put("ids",JSONArray(f.peers.map { it.id })))
                }
            }
            model.clear()
            assertTrue(model.muted && !model.confirmed && model.frame==null)
            lost=true
            log(JSONObject().put("lost",pass))
        }
        assertTrue(expired && restored && unknown)
    }
}
