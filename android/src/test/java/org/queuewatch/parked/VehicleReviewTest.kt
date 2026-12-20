package org.queuewatch.parked

import org.junit.Assert.*
import org.junit.Test

class VehicleReviewTest {
    private val host = VehicleHost(3,true,true)
    private val sample = SpeedSample(0.0,3000,true)

    @Test fun noHostNoPermissionAndDisconnectDiscardVehicleData() {
        assertEquals(Comparison.CONSISTENT,compareSpeed(host,sample,sample,3000))
        for (h in listOf(null,host.copy(api=2),host.copy(eligible=false),host.copy(permitted=false)))
            assertEquals(Comparison.PHONE_ONLY,compareSpeed(h,sample,sample,3000))
        assertFalse(Profile().vehicleBraking)
    }

    @Test fun rejectIncomparableSpeeds() {
        for (v in listOf(null,sample.copy(reliable=false),sample.copy(rawMps=Double.NaN),
            sample.copy(rawMps=-1.0),sample.copy(elapsedMs=3001),sample.copy(elapsedMs=2499),
            sample.copy(elapsedMs=999))) {
            assertEquals(Comparison.PHONE_ONLY,compareSpeed(host,v,sample,3000))
            assertEquals(Comparison.PHONE_ONLY,compareSpeed(host,sample,v,3000))
        }
        assertEquals(Comparison.DISAGREEMENT,compareSpeed(host,sample.copy(rawMps=3.0),sample,3000))
    }

    @Test fun movementBlocksBothOutboundFeatures() {
        val moving = Profile(Band.READY,Band.READY,Band.READY,Band.READY,Band.READY,Band.READY,moving=true)
        assertNull(moving.flags())
        for (kind in EventKind.entries) assertNull(observation(kind,moving,true,null))
    }
}
