package org.queuewatch.parked

import kotlin.math.*

internal data class BusFix(val time: Long, val lon: Double, val lat: Double,
                           val speed: Double?, val bearing: Double?)

// Each instance lives for one response. Never retain identifiers between polls.
internal class BusBatch {
    private val fixes = HashMap<String,BusFix>()
    private val conflicts = HashSet<String>()

    fun add(id:String, fix:BusFix, now:Long) {
        if (id.isBlank() || fix.time <= 0 || fix.time > now || now - fix.time > 60 ||
            fix.lon !in -180.0..180.0 || fix.lat !in -90.0..90.0) return
        val previous = fixes[id]
        if (previous==null || fix.time>previous.time) {
            fixes[id]=fix
            conflicts.remove(id)
        } else if (previous.time==fix.time && previous!=fix) conflicts.add(id)
    }

    fun project(header:Long,now:Long,axis:RoadAxis): BusWindow? {
        if(header<=0 || header>now || now-header>60) return null
        val projected=mutableListOf<BusPoint>()
        for((id,f) in fixes) {
            if(id in conflicts || now-f.time !in 0L..60L) continue
            val p=axis.project(f.lon,f.lat,20.0) ?: continue
            val speed=f.speed?.takeIf {it in 0.0..55.0}
            val course=f.bearing?.takeIf {it in 0.0..360.0 && speed!=0.0}
            val dir=if(course==null) null else p.direction(course) ?: continue
            projected.add(BusPoint(p.metres,dir,speed?.times(3.6),f.time))
        }
        return BusWindow(header,now,projected)
    }

    fun summarize(header:Long,now:Long,geometry:List<Pair<Double,Double>>) =
        if(geometry.size<2) null else project(header,now,RoadAxis(geometry))?.summary(now)
}

internal data class BusPoint(val metres:Double,val dir:Int?,val speed:Double?,val at:Long)
internal data class BusMarker(val index: Int, val distance: Double, val at: Long, val speed: Double?)
internal class BusWindow(val header:Long,val sampled:Long,private val points:List<BusPoint>) {
    // Never infer a vehicle identity across polls. Each marker is a single reported position.
    fun markers(now: Long, view: TrafficView): List<BusMarker> {
        if (view.road.indexed || now !in sampled until sampled + 60 || now - header !in 0L..60L) return emptyList()
        val fix = view.fix
        if (fix != null && (fix.dir != view.dir || fix.road.id != view.road.id)) return emptyList()
        val origin = fix?.metres ?: if (view.dir == 1) 0.0 else view.road.axis.length
        return points.mapIndexedNotNull { index, p ->
            if (now - p.at !in 0L..60L || !view.includes(p.metres, p.dir ?: return@mapIndexedNotNull null))
                return@mapIndexedNotNull null
            BusMarker(index, (p.metres - origin) * view.dir, p.at, p.speed)
        }.sortedBy { it.distance }.take(3)
    }

    fun summary(now:Long,view:TrafficView?=null):Traffic? {
        if(now !in sampled until sampled+60 || now-header !in 0L..60L) return null
        val speeds=mutableListOf<Double>()
        var count=0
        for(p in points) {
            if(view!=null && (!view.includes(p.metres,p.dir ?: continue) || now-p.at !in 0L..60L)) continue
            count++
            p.speed?.let(speeds::add)
        }
        speeds.sort()
        val n=speeds.size
        val median=if(n==0) null else (speeds[(n-1)/2]+speeds[n/2])/2
        return Traffic(sampled,sampled+60,sourceAt=header,fixCount=count,speedCount=n,medianKph=median)
    }
}
