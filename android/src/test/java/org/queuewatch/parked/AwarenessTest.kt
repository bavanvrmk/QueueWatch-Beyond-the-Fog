package org.queuewatch.parked

import org.junit.Assert.*
import org.junit.Test
import java.nio.ByteBuffer

class AwarenessTest {
    @Test fun qualityUsesPaddedLuminanceAndNeverEstimatesRange() {
        fun frame(value: (Int)->Int): Detail {
            val bytes=ByteBuffer.wrap(ByteArray(80*48){value(it).toByte()})
            return frameDetail(bytes,64,48,80,1)
        }
        assertEquals(Detail.DARK,frame{10})
        assertEquals(Detail.GLARE,frame{245})
        assertEquals(Detail.FLAT,frame{125})
        assertEquals(Detail.LIMITED,frame{100+it%16})
        assertEquals(Detail.TEXTURE,frame{if (it%2==0) 60 else 180})
        assertEquals(Detail.UNKNOWN,frameDetail(ByteBuffer.allocate(5),64,48,80,1))
    }

    @Test fun routeRequiresLiveDirectionalEvidence() {
        val sample=Traffic(100,150,-1)
        assertEquals(Notice.MISSING,notice(false,true,null,-1,101))
        assertEquals(Notice.OFFLINE,notice(false,false,sample,-1,101))
        assertEquals(Notice.EXPIRED,notice(false,true,sample,-1,150))
        assertEquals(Notice.EXPIRED,notice(false,true,sample,-1,99))
        assertEquals(Notice.UNCERTAIN,notice(false,true,sample,null,101))
        assertEquals(Notice.LIMITED,notice(false,true,sample,1,101))
        assertEquals(Notice.PAUSED,notice(true,true,sample,-1,101))
        assertEquals(Notice.POSSIBLE,notice(false,true,sample,-1,101))
        assertEquals(Notice.LIMITED,notice(false,true,Traffic(100,150),-1,101))
    }

    @Test fun muteFocusExpiryAndLossPriority() {
        val gate=SpeechGate()
        assertFalse(gate.accept(Notice.POSSIBLE,1,20,true,true))
        assertFalse(gate.accept(Notice.POSSIBLE,1,20,false,false))
        assertFalse(gate.accept(Notice.POSSIBLE,20,20,false,true))
        assertTrue(gate.accept(Notice.POSSIBLE,21,100,false,true))
        assertFalse(gate.accept(Notice.POSSIBLE,22,100,false,true))
        assertTrue(gate.accept(Notice.OFFLINE,23,100,false,true))
        assertFalse(gate.accept(Notice.POSSIBLE,24,100,false,true))
        assertTrue(gate.accept(Notice.POSSIBLE,16000,20000,false,true))
    }
}
