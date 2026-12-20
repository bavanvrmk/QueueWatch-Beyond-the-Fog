package org.queuewatch.parked

import org.json.JSONArray
import org.json.JSONObject

internal data class CueRule(val id:String, val title:String, val relation:String, val gap:Int, val closing:Int) {
    fun match(frame:DemoFrame?,now:Long): DemoPeer? {
        if(frame==null || now !in frame.timestamp until frame.expires) return null
        return frame.peers.singleOrNull {
            it.id==id && it.relation==relation && it.gap!=null && it.gap<=gap &&
                it.closing!=null && it.closing>=closing
        }
    }
}

// Offline replay uses exactly the same half-second observations as the browser.
internal class PhoneReplay(raw:String) {
    private val data=JSONObject(raw)
    private val frames=data.getJSONArray("frames")
    val last=frames.length()-1
    val rules=data.getJSONArray("cues").let { list ->
        List(list.length()){i ->
            val r=list.getJSONObject(i)
            CueRule(r.getString("id"),r.getString("title"),r.getString("relation"),
                r.getInt("gap"),r.getInt("closing"))
        }
    }
    fun nextGap(tick:Int,peer:DemoPeer):Int? {
        if(tick !in 0 until last) return null
        val next=frames.getJSONArray(tick+1)
        for(i in 0 until next.length()){
            val row=next.getJSONArray(i)
            if(row.getString(0)==peer.id && row.getString(1)==peer.relation && !row.isNull(2))
                return row.getInt(2)
        }
        return null
    }
    fun packet(index:Int,now:Long):String {
        val rows=JSONArray()
        val frame=frames.getJSONArray(index)
        for(i in 0 until frame.length()){
            val r=frame.getJSONArray(i)
            rows.put(JSONObject().put("vehicleId",r.getString(0)).put("relation",r.getString(1))
                .put("distanceMeters",r.get(2)).put("closingSpeedKmh",r.get(3))
                .put("expiresAt",if(r.isNull(2)) JSONObject.NULL else now+2000L))
        }
        return JSONObject().put("simulated",true).put("timestamp",now)
            .put("expiresAt",now+2000L).put("results",rows).toString()
    }
}
