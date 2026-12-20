package org.queuewatch.parked

import kotlin.math.*

data class Network(val path:String,val name:String)
val Road.network:Network get()=when(id) {
    "mumbai-road","medchal" -> Network("tgsrtc","TGSRTC")
    "delhi" -> Network("delhi","DTC + Cluster")
    "gst" -> Network("mapsv2","MTC")
    "guntur" -> Network("apsrtc","APSRTC")
    else -> error("Unknown traffic network")
}

val Road.highway get()=label.substringBefore(" · ")
fun Road.endpoint(dir:Int):String {
    val names=label.substringAfter(" · ")
    return if(dir==1) names.substringAfter(" to ") else names.substringBefore(" to ")
}

data class Projection(val metres:Double,val offset:Double,val heading:Double) {
    fun direction(course:Double, error:Double=0.0):Int? {
        if(course !in 0.0..360.0 || error !in 0.0..25.0) return null
        val angle=abs((course-heading+900)%360-180)
        return when {
            angle+error<=40 -> 1
            180-angle+error<=40 -> -1
            else -> null
        }
    }
}

// Road distance increases from the first endpoint. Both phone and bus use the same axis.
class RoadAxis(points:List<Pair<Double,Double>>) {
    private val origin=points.first()
    private val scale=111195*cos(Math.toRadians(origin.second))
    private val left=points.minOf {it.first}-.003
    private val right=points.maxOf {it.first}+.003
    private val bottom=points.minOf {it.second}-.003
    private val top=points.maxOf {it.second}+.003
    private class Edge(val x:Double,val y:Double,val u:Double,val v:Double,
                       val start:Double,val size:Double,val heading:Double)
    private val edges=ArrayList<Edge>()
    val length:Double

    init {
        var start=0.0
        for((a,b) in points.zipWithNext()) {
            val u=(b.first-a.first)*scale
            val v=(b.second-a.second)*111195
            val size=hypot(u,v)
            if(size<.01) continue
            edges.add(Edge((a.first-origin.first)*scale,(a.second-origin.second)*111195,
                u,v,start,size,Math.toDegrees(atan2(u,v))))
            start+=size
        }
        length=start
    }

    fun point(metres:Double):Pair<Double,Double> {
        require(metres in 0.0..length && edges.isNotEmpty())
        val e=edges.last { it.start<=metres }
        val t=((metres-e.start)/e.size).coerceIn(0.0,1.0)
        return origin.first+(e.x+t*e.u)/scale to origin.second+(e.y+t*e.v)/111195
    }

    fun project(lon:Double,lat:Double,radius:Double):Projection? {
        if(lon !in left..right || lat !in bottom..top) return null
        val x=(lon-origin.first)*scale
        val y=(lat-origin.second)*111195
        var best:Projection?=null
        var low=Double.POSITIVE_INFINITY
        var high=Double.NEGATIVE_INFINITY
        for(e in edges) {
            val dx=x-e.x
            val dy=y-e.y
            val t=((dx*e.u+dy*e.v)/(e.size*e.size)).coerceIn(0.0,1.0)
            val offset=hypot(dx-t*e.u,dy-t*e.v)
            if(offset>radius) continue
            val m=e.start+t*e.size
            low=min(low,m)
            high=max(high,m)
            if(high-low>2*radius+20) return null // Ambiguous near a loop or a folded axis.
            if(best==null || offset<best.offset) best=Projection(m,offset,e.heading)
        }
        return best
    }
}

// Session only. No position, heading or route enters planner flags or debug output.
data class HighwayFix(val road:Road,val metres:Double,val uncertainty:Double,val dir:Int?,val offset:Double=0.0)

class RoadMatch(private val roads:List<Road>,
                private val grids:List<(Double,Double)->List<Road>> = emptyList()) {
    private var previous:HighwayFix?=null
    private var confirmed:HighwayFix?=null
    private var last=-1L

    private var reason="Waiting for two accurate fixes."
    fun hint(now:Long)=if(last>=0 && now-last>10000) "Waiting for a newer location." else reason
    fun clear() {
        previous=null
        confirmed=null
        last=-1L
        reason="Waiting for two accurate fixes."
    }

    fun update(lon:Double,lat:Double,accuracy:Float,at:Long,now:Long,
               bearing:Float?=null,error:Float?=null,speed:Float?=null) {
        if(now-at !in 0L..10000L) return clear()
        if(accuracy !in 0.1f..20f) {
            clear()
            reason="Highway matching needs location accuracy within 20 m."
            return
        }
        if(at<=last) return
        fun candidates(group:List<Road>)=group.mapNotNull { road ->
            val p=road.axis.project(lon,lat,35.0-accuracy) ?: return@mapNotNull null
            val dir=if(bearing!=null && error!=null && speed!=null && speed in 1.5f..55f)
                p.direction(bearing.toDouble(),error.toDouble()) else null
            HighwayFix(road,p.metres,accuracy.toDouble(),dir,p.offset)
        }
        var hits=candidates(roads)
        for(grid in grids) {
            if(hits.isNotEmpty()) break
            hits=candidates(grid(lon,lat))
        }
        // Do not pick an arbitrary branch at a junction or switch between parallel roads.
        val ordered=hits.sortedBy { it.offset }
        val hit=ordered.firstOrNull()?.takeIf { closest ->
            ordered.drop(1).all { other ->
                closest.road.highway==other.road.highway &&
                    other.offset-closest.offset>2*accuracy
            }
        }
        val old=previous
        confirmed=null
        if(old!=null && hit!=null && old.road.id==hit.road.id && at-last<=10000) {
            val delta=hit.metres-old.metres
            val margin=hit.uncertainty+old.uncertainty
            if(abs(delta)<=55.0*(at-last)/1000+margin) {
                val direction=hit.dir?.takeIf { old.dir==it && delta*it >= -margin }
                confirmed=hit.copy(dir=direction)
            }
        }
        reason=if(hit==null) "Location does not identify a single supported stretch."
            else "Waiting for a second consistent fix."
        previous=hit
        last=at
    }

    fun position(now:Long)=confirmed?.takeIf { now-last in 0L..10000L }
    fun current(now:Long)=position(now)?.road?.takeUnless { it.indexed }
}

data class TrafficView(val road:Road,val dir:Int,val fix:HighwayFix?) {
    init { require(abs(dir)==1 && (fix==null || fix.road.id==road.id)) }
    val aheadMetres=if(fix==null) road.axis.length else min(5000.0,
        if(dir==1) road.axis.length-fix.metres else fix.metres)
    val margin=(fix?.uncertainty ?: 0.0)+20.0
    fun includes(metres:Double,heading:Int):Boolean {
        if(dir!=heading || metres !in 0.0..road.axis.length) return false
        if(fix==null) return true
        val distance=(metres-fix.metres)*dir
        return distance>margin && distance<=aheadMetres
    }
}
