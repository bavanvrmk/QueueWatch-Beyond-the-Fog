package org.queuewatch.parked

import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import javax.net.ssl.HttpsURLConnection
import kotlin.math.*
import org.json.JSONArray
import org.json.JSONObject

internal data class RouteSlice(val start:Double,val end:Double)

internal fun TrafficView.slice():RouteSlice? {
    val length=road.axis.length
    val start=fix?.metres ?: if(dir==1) 0.0 else length
    // Quantise forward to the next 250 m boundary for a personal check.
    val from=when {
        fix==null -> start
        dir==1 -> ceil((start+margin)/250)*250
        else -> floor((start-margin)/250)*250
    }
    val to=(start+dir*aheadMetres).coerceIn(0.0,length)
    if((to-from)*dir<250) return null
    return RouteSlice(from,to)
}

internal enum class Provider(val label:String) { AWS("Amazon Location"), TOMTOM("TomTom") }
internal data class CarReading(val title:String,val detail:String,val at:Long)

private fun pair(p:Pair<Double,Double>)=JSONArray().put(p.first).put(p.second)
private fun duration(s:Int)="${s/60} min ${s%60} s"

internal fun fetchCars(provider:Provider,key:String,road:Road,slice:RouteSlice):CarReading {
    val started=System.currentTimeMillis()/1000
    val axis=road.axis
    val token=URLEncoder.encode(key,"UTF-8")
    val middle=(slice.start+slice.end)/2
    val p=axis.point(middle)
    val url=if(provider==Provider.AWS) "https://routes.geo.ap-south-1.amazonaws.com/v2/routes?key=$token"
        else "https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/12/json?point=${p.second},${p.first}&unit=KMPH&key=$token"
    val conn=URL(url).openConnection() as HttpsURLConnection
    try {
        conn.connectTimeout=5000
        conn.readTimeout=8000
        conn.useCaches=false
        conn.instanceFollowRedirects=false
        if(provider==Provider.AWS) {
            conn.requestMethod="POST"
            conn.doOutput=true
            conn.setRequestProperty("Content-Type","application/json")
            val body=JSONObject().put("Origin",pair(axis.point(slice.start)))
                .put("Destination",pair(axis.point(slice.end))).put("TravelMode","Car")
                .put("DepartNow",true).put("Traffic",JSONObject().put("Usage","UseTrafficData"))
                .put("LegAdditionalFeatures",JSONArray().put("Summary").put("Incidents"))
                .put("LegGeometryFormat","Simple")
            conn.outputStream.use { it.write(body.toString().toByteArray()) }
        }
        require(conn.responseCode==200)
        val data=JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
        if(provider==Provider.AWS) {
            val legs=data.getJSONArray("Routes").getJSONObject(0).getJSONArray("Legs")
            require(legs.length()==1)
            val leg=legs.getJSONObject(0).getJSONObject("VehicleLegDetails")
            val s=leg.getJSONObject("Summary").getJSONObject("Overview")
            val distance=s.getInt("Distance")
            val time=s.getInt("Duration")
            val best=s.getInt("BestCaseDuration")
            require(distance>0 && time>=best && best>0)
            val km="%.1f km".format(Locale.ROOT,distance/1000.0)
            if(BuildConfig.DEBUG && abs(slice.end-slice.start)==axis.length) {
                val points=legs.getJSONObject(0).optJSONObject("Geometry")?.optJSONArray("LineString")
                val total=points?.length() ?: 0
                val near=(0 until total).count { i ->
                    val p=points?.optJSONArray(i)
                    p!=null && axis.project(p.optDouble(0),p.optDouble(1),100.0)!=null
                }
                android.util.Log.d("QWRoute","mappedM=${axis.length.roundToInt()} routeM=$distance within100m=$near/$total")
            }
            return CarReading(duration(time)+" · "+km,
                "Best case "+duration(best)+" · "+leg.getJSONArray("Incidents").length()+
                " incidents returned. Estimated car route between points. It may take another road.",started)
        }
        val flow=data.getJSONObject("flowSegmentData")
        val coords=flow.getJSONObject("coordinates").getJSONArray("coordinate")
        val line=RoadAxis(List(coords.length()) { i ->
            val item=coords.getJSONObject(i)
            item.getDouble("longitude") to item.getDouble("latitude")
        })
        val match=requireNotNull(line.project(p.first,p.second,20.0))
        val local=requireNotNull(axis.project(p.first,p.second,20.0))
        require(local.direction((match.heading+360)%360)!=null)
        val speed=flow.getInt("currentSpeed")
        val confidence=flow.getDouble("confidence")
        require(speed in 0..200 && confidence in 0.7..1.0)
        return CarReading("$speed km/h · nearby segment",
            "Confidence ${(confidence*100).roundToInt()}% · Direction unverified. "+
            if(flow.getBoolean("roadClosure")) "Closure flag present. Verify independently." else "Traffic flow estimate.",started)
    } finally { conn.disconnect() }
}
