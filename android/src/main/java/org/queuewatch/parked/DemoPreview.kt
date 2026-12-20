package org.queuewatch.parked

import org.json.JSONArray
import org.json.JSONObject

internal data class DemoPeer(val id:String,val relation:String,val gap:Int?,val closing:Double?) {
    fun text()=if(gap==null) "Unknown" else "$relation · $gap m · $closing km/h"
}
internal data class DemoFrame(val timestamp:Long,val expires:Long,val peers:List<DemoPeer>)

// JSONObject numeric getters otherwise coerce strings and truncate fractional numbers.
private fun JSONObject.whole(key: String): Long {
    val value = get(key)
    require(value is Int || value is Long)
    return (value as Number).toLong()
}

// A display-only model. Never convert a demo peer into a Traffic, Notice or RoadEvent.
internal class DemoPreview(private val localVoiceCheck:Boolean=false,private val stop:()->Unit) {
    var frame:DemoFrame?=null
        private set
    var confirmed=false
        private set
    var muted=true
        private set
    private var latest=-1L

    fun clear(){
        frame=null
        mute()
    }
    fun mute(){
        muted=true
        confirmed=false
        stop()
    }
    fun check(now:Long,steady:Boolean){
        val f=frame
        if(f!=null && now !in f.timestamp until f.expires) {
            // Local voice checks never read the fixture. A relay must stay fresh throughout.
            if(localVoiceCheck) frame=null else clear()
        }
        if(!steady && (confirmed || !muted)) mute()
    }
    fun confirm(steady:Boolean){
        confirmed=steady && (localVoiceCheck || frame!=null)
    }
    fun audition(now:Long,steady:Boolean):Long{
        check(now,steady)
        if(!confirmed || !muted)return 0
        muted=false
        return 8000L // Watchdog for a reviewed voice sample, independent of the row lifetime.
    }
    fun receive(raw:String,now:Long):DemoFrame? {
        val next=runCatching {
            require(raw.length<=8192)
            val obj=JSONObject(raw)
            require(obj.get("simulated")==true)
            val at=obj.whole("timestamp")
            val end=obj.whole("expiresAt")
            require(at>latest && at>=0 && end-at==2000L && now in at until end)
            val list=obj.getJSONArray("results")
            require(list.length() in 1..5)
            val peers=List(list.length()){i->
                val row=list.getJSONObject(i)
                val id=row.getString("vehicleId")
                val relation=row.getString("relation")
                require(id.matches(Regex("sim-00[2-6]")))
                if(relation=="unknown"){
                    require(listOf("distanceMeters","closingSpeedKmh","expiresAt").all { row.has(it) && row.isNull(it) })
                    DemoPeer(id,relation,null,null)
                } else {
                    require(relation in setOf("ahead","behind","oncoming") && row.whole("expiresAt")==end)
                    val gap=row.whole("distanceMeters")
                    val speed=(row.get("closingSpeedKmh") as Number).toDouble()
                    require(gap in 0L..20000L && speed in -320.0..320.0)
                    DemoPeer(id,relation,gap.toInt(),speed)
                }
            }
            require(peers.distinctBy { it.id }.size==peers.size)
            DemoFrame(at,end,peers)
        }.getOrNull()
        if(next==null) clear() else {
            latest=next.timestamp
            frame=next
        }
        return frame
    }

    fun replay(json:String,now:Long,reverse:Boolean=false):DemoFrame? {
        val fixture=JSONArray(json).getJSONObject(if(reverse)1 else 0)
        val rows=fixture.getJSONArray("expected")
        for(i in 0 until rows.length()){
            val row=rows.getJSONObject(i)
            if(!row.isNull("expiresAt"))row.put("expiresAt",now+2000)
        }
        return receive(JSONObject().put("timestamp",now).put("expiresAt",now+2000)
            .put("simulated",true).put("results",rows).toString(),now)
    }
}
