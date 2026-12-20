package org.queuewatch.parked

import kotlin.math.*

// DSERT-RoLL logistic screen. Scores are not calibrated probabilities.
internal fun fogScore(y:IntArray):Double? {
    if(y.size!=3072 || y.any { it !in 0..255 }) return null
    val weights=doubleArrayOf(.007620844623,-.003024487512,-1.798895477,2.835285495,-.06360623651,-.04748011504,
        -.002399986955,.001915830096,-.5792503625,-4.043666144,-.02835171355,-.003522682266)
    var sum=-.7407823724551226
    var i=0
    for(rows in listOf(8..27,28..43)){
        var total=0.0; var sq=0.0; var dark=0; var bright=0; var dx=0; var dy=0
        for(r in rows) for(c in 0..63){
            val j=r*64+c
            val v=y[j]
            total+=v; sq+=v*v
            if(v<64) dark++
            if(v>230) bright++
            if(c>0) dx+=abs(v-y[j-1])
            if(r>rows.first) dy+=abs(v-y[j-64])
        }
        val n=rows.count()*64.0
        val mean=total/n
        val sd=sqrt(max(0.0,sq/n-mean*mean))
        if(sd<4 || mean<35 || bright>n*.95) return null
        for(f in doubleArrayOf(mean,sd,dark/n,bright/n,dx/(n-rows.count()),dy/(n-64))) sum+=weights[i++]*f
    }
    return 1/(1+exp(-sum))
}

internal data class BoxHit(val kind:String,val score:Float,val l:Float,val t:Float,val r:Float,val b:Float){
    fun overlap(o:BoxHit):Float {
        val area=max(0f,min(r,o.r)-max(l,o.l))*max(0f,min(b,o.b)-max(t,o.t))
        return area/((r-l)*(b-t)+(o.r-o.l)*(o.b-o.t)-area)
    }
}
internal data class Track(val id:Int,val hit:BoxHit,val consecutive:Int)
internal data class Observation(val time:Long,val tracks:List<Track>,val fog:Boolean,val score:Double?)
internal class Tracker {
    private var last=-1L
    private var next=1
    private var streak=0
    private var previous=listOf<Track>()
    fun update(now:Long,hits:List<BoxHit>,score:Double?):Observation {
        if(last>=0 && now-last !in 1..1200){ previous=emptyList(); streak=0 }
        last=now
        val pool=previous.toMutableList()
        previous=hits.filter { it.score in .5f..1f && it.l<it.r && it.t<it.b }
            .sortedByDescending { it.score }.map { hit ->
                val old=pool.filter { it.hit.kind==hit.kind && it.hit.overlap(hit)>=.35f }
                    .maxByOrNull { it.hit.overlap(hit) }
                if(old!=null) pool.remove(old)
                Track(old?.id ?: next++,hit,(old?.consecutive ?: 0)+1)
            }
        streak=if(score!=null && score in .75..1.0) streak+1 else 0
        return Observation(now,previous.filter { it.consecutive>=3 },streak>=3,score)
    }
}
