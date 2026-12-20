package org.queuewatch.parked

import java.nio.ByteBuffer
import kotlin.math.*

/** Read-only QWR2. The index is searched in place, without expanding the national map. */
internal class RoadGrid(private val data:ByteBuffer,private val source:String) {
    val labels:List<String>
    val sections:Int
    private val count:Int
    private val table:Int
    private val cache=object:LinkedHashMap<Int,Road>(64,.75f,true) {
        override fun removeEldestEntry(eldest:MutableMap.MutableEntry<Int,Road>)=size>48
    }
    init {
        require(data.int==0x51575232)
        val names=data.int
        sections=data.int
        count=data.int
        labels=List(names) {
            val bytes=ByteArray(data.short.toInt())
            data.get(bytes)
            String(bytes,Charsets.UTF_8)
        }
        table=data.position()
    }

    private fun road(at:Int):Road=cache.getOrPut(at) {
        val label=labels[data.getShort(at).toInt()]
        val points=List(data.getShort(at+2).toInt()) { i ->
            data.getInt(at+4+i*8)/1e6 to data.getInt(at+8+i*8)/1e6
        }
        val start=points.first()
        val end=points.last()
        val angle=atan2((end.first-start.first)*cos(Math.toRadians(start.second)),end.second-start.second)
        val compass=listOf("north","northeast","east","southeast","south","southwest","west","northwest")
        val d=(angle*4/PI).roundToInt()+8
        Road("in-$source-$at",label+" · "+compass[(d+4)%8]+" to "+compass[d%8],points)
    }

    fun near(lon:Double,lat:Double):List<Road> {
        if(lon !in 67.0..99.0 || lat !in 6.0..38.0) return emptyList()
        val key=(lon*20).toInt()*1000+(lat*20).toInt()
        var lo=0
        var hi=count-1
        while(lo<=hi) {
            val mid=(lo+hi)/2
            val row=table+mid*12
            val id=data.getInt(row)
            if(id<key) lo=mid+1
            else if(id>key) hi=mid-1
            else {
                val first=data.getInt(row+4)
                val x=(lon*1e6).toInt()
                val y=(lat*1e6).toInt()
                val hits=ArrayList<Road>()
                repeat(data.getInt(row+8)) { i ->
                    val at=data.getInt(first+i*4)
                    // Reject distant edges before allocating a RoadAxis.
                    var u=data.getInt(at+4)
                    var v=data.getInt(at+8)
                    for(j in 1 until data.getShort(at+2).toInt()) {
                        val a=data.getInt(at+4+j*8)
                        val b=data.getInt(at+8+j*8)
                        if(x in min(u,a)-500..max(u,a)+500 && y in min(v,b)-500..max(v,b)+500) {
                            hits.add(road(at))
                            break
                        }
                        u=a
                        v=b
                    }
                }
                return hits
            }
        }
        return emptyList()
    }
}

val Road.indexed get()=id.startsWith("in-")
