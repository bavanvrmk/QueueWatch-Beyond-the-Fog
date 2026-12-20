package org.queuewatch.parked

import java.net.URL
import javax.net.ssl.HttpsURLConnection
import org.json.JSONObject

internal class City(val id:String,val west:Double,val south:Double,val east:Double,val north:Double) {
    operator fun contains(point:Pair<Double,Double>)=point.first in west..east && point.second in south..north
}

// Source coverage from https://api.reclaim.city/traffic/v1/cities
internal val cities=listOf(
    City("hyderabad",78.05,17.0,78.8,17.75),
    City("bengaluru",77.3,12.7,77.9,13.3),
    City("chennai",79.95,12.75,80.35,13.35),
    City("delhi",76.8,28.35,77.45,28.9),
    City("mumbai",72.75,18.85,73.25,19.5),
    City("chandigarh",76.6,30.6,76.95,30.85),
    City("pune",73.65,18.4,74.1,18.78)
)

internal fun TrafficView.region():City? {
    val at=fix?.metres ?: road.axis.length/2
    val point=road.axis.point(at.coerceIn(0.0,road.axis.length))
    return cities.singleOrNull { point in it }
}

internal class Bulletin(val lon:Double,val lat:Double,val start:Long,val end:Long)
internal class Bulletins(val updated:Long,val items:List<Bulletin>) {
    fun count(view:TrafficView,now:Long):Int? {
        if(now-updated !in 0L..1800L) return null
        return items.count { report ->
            val m=view.road.axis.project(report.lon,report.lat,175.0)?.metres
            now in report.start until report.end && m!=null && view.includes(m,view.dir)
        }
    }
}

internal fun readPolice(city:City):Bulletins {
    // Deliberately request the city, never a GPS-centred bounding box.
    val url=URL("https://api.reclaim.city/traffic/v1/${city.id}/alerts?state=active")
    val conn=url.openConnection() as HttpsURLConnection
    try {
        conn.connectTimeout=6000
        conn.readTimeout=10000
        conn.instanceFollowRedirects=false
        conn.useCaches=false
        require(conn.responseCode==200)
        val body=JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
        val freshness=body.getJSONObject("freshness")
        require(body.getString("city")==city.id && freshness.getBoolean("ok"))
        val items=body.getJSONArray("features")
        val unique=mutableMapOf<String,Bulletin>()
        for(i in 0 until items.length()) {
            val f=items.optJSONObject(i) ?: continue
            val p=f.optJSONObject("properties") ?: continue
            val id=p.optString("id")
            if(id.isBlank() || p.optString("status")!="active") continue
            val geo=f.optJSONObject("geometry") ?: continue
            val point=if(geo.optString("type")=="Point") geo else {
                val parts=geo.optJSONArray("geometries") ?: continue
                (0 until parts.length()).mapNotNull { parts.optJSONObject(it) }
                    .firstOrNull { it.optString("type")=="Point" } ?: continue
            }
            val xy=point.optJSONArray("coordinates") ?: continue
            val x=xy.optDouble(0)
            val y=xy.optDouble(1)
            if(x !in 67.0..99.0 || y !in 6.0..38.0) continue
            val start=if(p.isNull("start")) 0L else p.optLong("start",-1)
            val end=if(p.isNull("end")) Long.MAX_VALUE else p.optLong("end",-1)
            if(start<0 || end<=start) continue
            unique[id]=Bulletin(x,y,start,end)
        }
        return Bulletins(freshness.getLong("source_updated"),unique.values.toList())
    } finally { conn.disconnect() }
}
