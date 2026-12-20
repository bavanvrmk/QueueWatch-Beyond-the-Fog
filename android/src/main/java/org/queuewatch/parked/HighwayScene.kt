package org.queuewatch.parked

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.border
import androidx.compose.ui.Alignment
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.unit.dp
import androidx.compose.ui.graphics.drawscope.*
import kotlin.math.roundToInt

private val aqua = Color(0xff72efd6)
private val amberLight = Color(0xffffbb74)
private val dusk = Color(0xff0d192a)

internal data class ScenePoint(val key: Int, val metres: Double, val opposite: Boolean = false)

@Composable
internal fun HighwayScene(title: String, caption: String, points: List<ScenePoint>,
                          simulation: Boolean, fog: Boolean = false, observer: Boolean = true, running: Boolean = false, alert: String? = null) {
    // Scroll scenery only in replay. Never extrapolate measured traffic.
    val travel = remember { mutableFloatStateOf(0f) }
    LaunchedEffect(running, simulation) {
        if (simulation && running) {
            val start = withFrameNanos { it }
            val phase = travel.floatValue
            while (true) withFrameNanos {
                travel.floatValue = ((phase + (it-start)/1_300_000_000.0) % 1).toFloat()
            }
        }
    }
    // Rasterize paint, glass and bloom once at 3x, then transform cached artwork.
    val art = remember {
        listOf(0,2,4,5).associateWith { id ->
            val image = ImageBitmap(420,450)
            CanvasDrawScope().draw(androidx.compose.ui.unit.Density(1f),
                androidx.compose.ui.unit.LayoutDirection.Ltr, Canvas(image), Size(420f,450f)) {
                withTransform({ translate(210f,330f); scale(3f,3f,Offset.Zero) }) {
                    drawTransport(id,id==4)
                }
            }
            image.prepareToDraw()
            image
        }
    }
    val positions = points.map { point ->
        key(point.key) {
            val position = animateFloatAsState(point.metres.toFloat(),
                tween(if (simulation) 500 else 350, easing=LinearEasing), label="Measured position")
            position to point
        }
    }
    Column(Modifier.fillMaxWidth().clip(rounding).background(dusk)) {
        Text(title, style=Label, color=if(simulation) amberLight else aqua,
            modifier=Modifier.padding(horizontal=14.dp, vertical=10.dp))
        Box(Modifier.fillMaxWidth().height(240.dp).clipToBounds()) {
            Canvas(Modifier.matchParentSize().graphicsLayer()) {
                val w=size.width
                val h=size.height
                val horizon=h*.34f
                val mid=w*.5f
                val scale=minOf(w*.76f,h*1.5f)
                fun polygon(color:Color,vararg xy:Pair<Float,Float>){
                    val path=Path()
                    xy.forEachIndexed { i,(x,y)-> if(i==0) path.moveTo(x,y) else path.lineTo(x,y) }
                    path.close()
                    drawPath(path,color)
                }
                fun glow(x:Float,y:Float,r:Float,color:Color){
                    val center=Offset(x,y)
                    drawCircle(Brush.radialGradient(listOf(color,color.copy(alpha=0f)),center,r),r,center)
                }
                drawRect(Brush.verticalGradient(listOf(Color(0xff273559),Color(0xffb47778),
                    Color(0xffffbb82)),endY=horizon))
                glow(w*.62f,h*.21f,h*.22f,Color(0xffffad66))
                drawCircle(Color(0xffffe2ae),h*.068f,Offset(w*.62f,h*.21f))
                for(layer in 0..2){
                    val ridge=Path().apply {
                        moveTo(0f,horizon)
                        for(i in 0..100){
                            val t=i/100f
                            val y=.29f+layer*.039f-kotlin.math.abs(t-.5f)*.34f+
                                .023f*kotlin.math.sin(20*t+layer)+.012f*kotlin.math.cos(i*2.3f)
                            lineTo(w*t,h*y)
                        }
                        lineTo(w,horizon)
                        close()
                    }
                    drawPath(ridge,listOf(Color(0xff875e77),Color(0xff514765),Color(0xff223049))[layer])
                }
                drawRect(Color(0xff182639),Offset(0f,horizon),Size(w,h-horizon))
                polygon(Color(0xff354053),mid to horizon,(mid-scale) to h,(mid+scale) to h)
                for(side in listOf(-1f,1f)){
                    fun roadX(z:Float,k:Float)=mid+side*scale*z*k
                    for(k in listOf(.02f,.88f)){
                        polygon(if(k<.5f) amberLight else Color(0xffbed0d9),mid to horizon,
                            roadX(1f,k) to h,roadX(1f,k+.014f) to h)
                    }
                }
            }
            val halo=remember {
                Brush.radialGradient(listOf(Color(0xafffbe82),Color(0x00ffbe82)),Offset.Zero,1f)
            }
            Canvas(Modifier.matchParentSize()) {
                val w=size.width
                val h=size.height
                val horizon=h*.34f
                val mid=w*.5f
                val scale=minOf(w*.76f,h*1.5f)
                val phase=travel.floatValue
                for(side in floatArrayOf(-1f,1f)){
                    fun roadX(z:Float,k:Float)=mid+side*scale*z*k
                    for(i in 1..18){
                        val step=i-phase
                        val near=1f/(1+step*.27f)
                        val far=1f/(1+(step+.38f)*.27f)
                        drawLine(Color(0x66e1efff),
                            Offset(roadX(near,.82f),horizon+(h-horizon)*near),
                            Offset(roadX(far,.82f),horizon+(h-horizon)*far),
                            scale*.019f*near)
                        if(i>12) continue
                        val z=near
                        val y=horizon+(h-horizon)*z
                        val x=roadX(z,1.06f)
                        if(x < -w*.24f || x>w*1.24f) continue
                        val lamp=Offset(roadX(z,.86f),y-z*h*.53f)
                        drawLine(Color(0xff141e32),Offset(x,y),Offset(x,lamp.y),2.dp.toPx()*z)
                        drawLine(Color(0xff141e32),Offset(x,lamp.y),lamp,2.dp.toPx()*z)
                        val radius=28.dp.toPx()*z
                        withTransform({ translate(lamp.x,lamp.y); scale(radius,radius,Offset.Zero) }) {
                            drawCircle(halo,1f,Offset.Zero)
                        }
                        drawCircle(Color(0xffffedbc),3.dp.toPx()*z,lamp)
                        drawCircle(amberLight,2.dp.toPx()*z,Offset(roadX(z,.94f),y))
                    }
                }
                fun vehicle(z:Float,front:Boolean,id:Int) {
                    val x=mid+scale*z*(if(front) .42f else -.42f)
                    val y=horizon+z*(h-horizon)
                    val sprite=art[id]
                    val unit=scale*z*(if(id==2) .0053f else .0046f)/(if(sprite!=null) 3f else 1f)
                    withTransform({ translate(x,y); scale(unit,unit,Offset.Zero) }) {
                        if(sprite!=null && front==(id==4)) drawImage(sprite,Offset(-210f,-330f))
                        else withTransform({ if(sprite!=null) scale(3f,3f,Offset.Zero) }) { drawTransport(id,front) }
                    }
                }
                var last=0f
                for((m,point) in positions.sortedByDescending { it.first.value }){
                    val z=.12f+.44f/(1f+m.value/(if(simulation) 100f else 700f))
                    val opposite=point.opposite
                    val depth=if(opposite) z else maxOf(z,last+.105f).coerceAtMost(.63f)
                    vehicle(depth,opposite,if(simulation) point.key else 5)
                    if(!opposite) last=depth
                }
            }
            // Keep the stationary observer out of the per-frame scenery pass.
            Canvas(Modifier.matchParentSize().graphicsLayer()) {
                if(observer) {
                    val scale=minOf(size.width*.76f,size.height*1.5f)
                    val unit=scale*.88f*.0046f/3f
                    withTransform({
                        translate(size.width*.5f-scale*.88f*.42f,size.height*(.34f+.88f*.66f))
                        scale(unit,unit,Offset.Zero)
                    }) { drawImage(art.getValue(0),Offset(-210f,-330f)) }
                }
                val h=size.height
                if(fog && simulation) drawRect(Brush.verticalGradient(listOf(Color.Transparent,Color(0xddd7e3ef),
                    Color.Transparent),endY=h*.85f))
            }
            // Above the fog layer, inside the animated viewport.
            if(simulation && alert!=null) {
                val accent=Color(0xffffc47c)
                Column(Modifier.align(Alignment.TopCenter).padding(8.dp)
                    .background(Color(0xf51e1420),rounding).border(1.dp,accent,rounding)
                    .padding(horizontal=12.dp,vertical=5.dp),
                    horizontalAlignment=Alignment.CenterHorizontally) {
                    Text("DEMO ALERT",style=Small,color=accent)
                    Text(alert,style=Label,color=Color.White)
                }
            }
        }
        Text(caption,style=Small,color=Color(0xffd7e3f2),
            modifier=Modifier.padding(horizontal=14.dp,vertical=10.dp))
    }
}

@Composable
internal fun BusScene(view: TrafficView?, window: BusWindow?, now: Long, online: Boolean, p: Profile) {
    val preview=view!=null && view.fix==null
    // Manual selection is context only. Never describe it as an automatic match.
    val confirmed=view?.fix?.dir!=null && view.fix.dir==view.dir
    val markers=if(online && view!=null && (confirmed || preview)) window?.markers(now,view).orEmpty()
        else emptyList()
    val reason=when {
        !online -> "Offline · Bus positions unavailable"
        view==null -> "Waiting for road and direction"
        view.road.indexed -> "No bus feed on this section"
        !confirmed && !preview -> "Automatic direction unavailable"
        window==null -> "No fresh bus feed"
        markers.isEmpty() -> "No matching reports · Traffic unknown"
        else -> "Last reported positions · Not to scale"
    }
    val title=when {
        preview -> "Bus reports · From section start"
        confirmed -> "Bus reports · Ahead on this route"
        else -> "Bus reports · Awaiting match"
    }
    key(window,view?.road?.id,view?.dir,preview) {
        HighwayScene(title,reason,markers.map { ScenePoint(it.index,it.distance) },
            simulation=false,observer=confirmed)
    }
    if(markers.isNotEmpty()){
        for(m in markers) {
            val speed=m.speed?.let { "${it.roundToInt()} km/h" } ?: "Speed unknown"
            Text("≈ ${m.distance.roundToInt()} m · $speed · ${now-m.at} s ago",style=Label)
        }
        Hint("Up to three reports. Positions may have changed. Other vehicles are not shown.")
    }
    if(!p.moving) Hint("Camera · ${p.detail.label} · Mist unknown")
}

// These silhouettes are art direction for the fixture IDs, never inferred classes.
private fun DrawScope.drawTransport(id:Int, front:Boolean) {
    val ink=Color(0xff091422)
    val chrome=Color(0xffd5e8f4)
    val lamp=if(front) Color(0xffffefb3) else Color(0xffff323e)
    val glass=Brush.verticalGradient(listOf(Color(0xff112037),Color(0xff516380),ink),-55f,-32f)
    fun box(x:Float,y:Float,w:Float,h:Float,c:Color,r:Float=2f) =
        drawRoundRect(c,Offset(x,y),Size(w,h),CornerRadius(r))
    fun line(x:Float,y:Float,u:Float,v:Float,c:Color,t:Float=2f) =
        drawLine(c,Offset(x,y),Offset(u,v),t,StrokeCap.Round)
    fun light(x:Float,y:Float,b:Float) {
        val p=Offset(x,y)
        drawCircle(Brush.radialGradient(listOf(lamp.copy(alpha=.85f),Color.Transparent),p,21f),21f,p)
        line(x-b,y-1,x+b,y+1,lamp,5f)
        line(x-b,y-2,x+b,y,Color.White,1.3f)
        drawOval(Brush.verticalGradient(listOf(lamp.copy(alpha=.32f),Color.Transparent),0f,30f),
            Offset(x-7,0f),Size(14f,30f))
    }
    if(id==2) {
        drawOval(ink,Offset(-19f,-5f),Size(38f,10f))
        box(-6f,-24f,12f,25f,ink)
        for(d in intArrayOf(-1,1)){
            line(0f,-49f,d*17f,-33f,ink,7f)
            line(d*9f,-30f,d*10f,-10f,ink,6f)
        }
        box(-12f,-55f,24f,31f,Color(0xfff68434),8f)
        box(-11f,-43f,22f,4f,chrome)
        drawCircle(ink,11f,Offset(0f,-63f))
        drawCircle(Color(0xff324961),8f,Offset(0f,-65f))
        line(-6f,-70f,4f,-70f,chrome)
        for(d in intArrayOf(-1,1)){
            line(d*14f,-34f,d*20f,-43f,ink)
            drawCircle(chrome,3f,Offset(d*20f,-43f))
            box(d*12f-3,-22f,6f,4f,amberLight)
        }
        box(-4f,-14f,8f,5f,chrome)
        light(0f,-23f,6f)
        return
    }
    drawOval(Color(0xcc030918),Offset(-63f,-8f),Size(126f,15f))
    for(d in intArrayOf(-1,1)) box(d*40f-7,-22f,14f,23f,ink)
    if(id==4 || id==5) {
        val truck=id==4
        val paint=if(truck) Color(0xffec7835) else Color(0xff497bcb)
        box(-48f,-99f,96f,94f,chrome,9f)
        box(-48f,-78f,96f,70f,paint,6f)
        box(-44f,-86f,88f,44f,ink,5f)
        box(-40f,-82f,80f,28f,Color(0xff364863))
        line(-36f,-78f,34f,-78f,Color(0xff7993ab))
        drawRoundRect(Brush.horizontalGradient(listOf(Color(0x66051426),Color.Transparent,
            Color(0x33ffffff),Color.Transparent,Color(0x66051426)),-48f,48f),
            Offset(-48f,-98f),Size(96f,92f),CornerRadius(8f))
        line(-33f,-56f,-12f,-80f,Color(0x33ffffff),8f)
        line(-17f,-56f,4f,-80f,Color(0x44ffffff),3f)
        if(truck) {
            for(i in -2..2) box(i*15f-3,-95f,6f,4f,amberLight)
            line(0f,-84f,0f,-44f,ink)
            line(-38f,-46f,-12f,-51f,ink)
            line(4f,-46f,30f,-51f,ink)
            box(-44f,-10f,88f,5f,ink)
            box(-29f,-39f,58f,27f,ink)
            for(i in 0..3) line(-25f,-35f+i*6,25f,-35f+i*6,chrome)
            for(d in intArrayOf(-1,1)) box(d*53f-4,-74f,8f,21f,ink)
        } else {
            box(-46f,-35f,92f,6f,chrome)
            box(-19f,-95f,38f,6f,ink)
            box(-23f,-25f,46f,12f,ink)
        }
    } else {
        val paint=if(id==0) listOf(Color(0xffd0fffa),Color(0xff459fae),Color(0xff0d6475),Color(0xff072c42))
            else listOf(Color.White,chrome,Color(0xff46526b),ink)
        drawPath(Path().apply {
            moveTo(-48f,-8f);lineTo(-50f,-31f);lineTo(-44f,-38f)
            quadraticBezierTo(-34f,-55f,-27f,-55f);lineTo(27f,-55f)
            quadraticBezierTo(34f,-55f,44f,-38f);lineTo(50f,-31f)
            lineTo(48f,-8f);lineTo(35f,-4f);lineTo(-35f,-4f);close()
        },Brush.verticalGradient(paint,-55f,-7f))
        drawPath(Path().apply {
            moveTo(-38f,-36f);lineTo(-29f,-51f);lineTo(29f,-51f);lineTo(38f,-36f);close()
        },glass)
        line(-24f,-54f,24f,-54f,Color(0xffffebcd))
        line(-32f,-37f,-21f,-50f,Color(0x40d6ecff),4f)
        line(-25f,-37f,-14f,-50f,Color(0x40d6ecff),1f)
        line(-10f,-37f,10f,-37f,Color(0xffff544b))
        line(-40f,-33f,40f,-33f,Color(0x99c6ffff),1f)
        box(-41f,-30f,82f,5f,ink)
        line(-32f,-27f,32f,-27f,Color(0xffdc3049),1f)
        drawCircle(chrome,2.5f,Offset(0f,-27f))
        box(-18f,-22f,36f,10f,ink,3f)
        box(-39f,-11f,78f,7f,ink,3f)
        for(d in intArrayOf(-1,1)){
            line(d*36f,-14f,d*23f,-11f,Color(0xff65cfd4),1f)
            line(d*36f,-8f,d*30f,-8f,chrome,2f)
            line(d*46f,-28f,d*42f,-21f,lamp,2f)
        }
        for(d in intArrayOf(-1,1)) line(d*44f,-30f,d*53f,-34f,ink,5f)
    }
    box(-10f,-20f,20f,6f,chrome)
    for(d in intArrayOf(-1,1)) light(d*36f,if(id==4||id==5) -18f else -28f,9f)
}
