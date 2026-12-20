package org.queuewatch.parked

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.*

private fun Band.label() = when(this) {
    Band.READY -> "Verified"
    Band.UNTESTED -> "Untested"
    Band.CHECKING -> "Checking…"
    Band.STALE -> "Expired"
    Band.ABSENT -> "Unavailable"
    Band.DENIED -> "No permission"
    Band.WEAK -> "Limited"
    Band.OFF -> "Off"
    Band.NO_SAMPLE -> "No sample"
    Band.WARM -> "Warm"
    Band.HOT -> "Too hot"
}

private fun Band.withAge(age:Long?) = when {
    this!=Band.READY || age==null -> label()
    age==0L -> "Just now"
    else -> "${age}s ago"
}

@Composable
fun Dashboard(page: Page,p: Profile,roads:List<Road>,road: OfflineRoad?,resumed: Boolean,steady:Boolean,location:()->Unit,
              camera:()->Unit,retry:()->Unit,plan: Proposal?,message: String,used:Boolean,
              ask:()->Unit,fingerprint:String,go:(Page)->Unit) {
    val paused=p.moving || p.mount==Mount.UNSTEADY || p.mode==Mode.PAUSED || !resumed
    val refreshEnabled=message!="Requesting review…" && p.camera!=Band.CHECKING
    val home: (() -> Unit)?=if(page==Page.HOME) null else ({go(Page.HOME)})
    var preview by remember(page,paused) { mutableStateOf<TrafficView?>(null) }
    val fix=p.highway.takeIf { resumed && p.mode!=Mode.PAUSED && p.location==Band.READY }
    var chosen by remember(fix?.road?.id,fix?.dir,paused) { mutableStateOf<Int?>(null) }
    val automatic=fix?.let { f -> (f.dir ?: chosen)?.let { TrafficView(f.road,it,f) } }
    val view=when {
        page==Page.ROADS && !paused -> preview
        page==Page.HOME || page==Page.VOICE -> automatic
        else -> null
    }
    Screen(page,home,locked=paused && home==null) {
        Awareness(p,road,resumed,steady,page==Page.VOICE,view) { status,valid,direction,traffic,now,loading,online,window ->
            when {
                paused && page==Page.HOME && view!=null && p.moving && p.mount!=Mount.UNSTEADY ->
                    Column(verticalArrangement=Arrangement.spacedBy(8.dp)) {
                        BusScene(view,window,now,online,p)
                        PassiveSummary(view,traffic,loading,now,online)
                    }
                paused -> RoadStatus(Notice.PAUSED,p)
                page==Page.SIMULATION && resumed -> SimulationPanel(steady)
                page==Page.SIMULATION -> Hint("Replay paused")
                page==Page.ROADS -> {
                    if(preview!=null) {
                        BusScene(preview!!,window,now,online,p)
                        RoadStatus(status,p,traffic,now,loading,preview)
                        PolicePanel(preview!!,now,online)
                        if(online) CarPanel(preview!!,now)
                        Action("Choose another stretch",secondary=true) {preview=null}
                    } else {
                        Hint("Offline matching covers 1,330 highway labels. Live bus previews are available for these five stretches.")
                        Hint("© OpenStreetMap contributors · ODbL · openstreetmap.org/copyright · MoRTH via India Geodata")
                        for(r in roads) Panel {
                            Text(r.label,style=Label,modifier=Modifier.padding(top=16.dp,bottom=8.dp))
                            for(d in listOf(1,-1)) {
                                Rule()
                                LineItem("Toward "+r.endpoint(d),"") {preview=TrafficView(r,d,null)}
                            }
                        }
                    }
                }
                page==Page.HOME -> {
                    val summary: @Composable ()->Unit = {
                        Column(verticalArrangement=Arrangement.spacedBy(8.dp)) {
                            BusScene(view,window,now,online,p)
                            RoadStatus(status,p,traffic,now,loading,view)
                            if(view!=null) {
                                PolicePanel(view,now,online)
                                if(online) CarPanel(view,now)
                            }
                            if(fix?.road?.id?.startsWith("in-osm-")==true)
                                Hint("© OpenStreetMap contributors · openstreetmap.org/copyright")
                            if(fix!=null && fix.dir==null) {
                                if(chosen==null) {
                                    for(d in listOf(1,-1)) Action("Toward "+fix.road.endpoint(d),secondary=true) {chosen=d}
                                } else Action("Change direction",secondary=true) {chosen=null}
                            }
                        }
                    }
                    val tools: @Composable ()->Unit = {
                        Column(verticalArrangement=Arrangement.spacedBy(16.dp)) {
                            Panel {
                                Row(Modifier.fillMaxWidth().heightIn(min=56.dp),verticalAlignment=Alignment.CenterVertically) {
                                    Text("Phone check",style=Section,modifier=Modifier.weight(1f))
                                    Row(Modifier.heightIn(min=48.dp).widthIn(min=48.dp)
                                        .clickable(role=Role.Button) {go(Page.PHONE)},verticalAlignment=Alignment.CenterVertically) {
                                        Text("Details",style=Label)
                                        Spacer(Modifier.width(4.dp))
                                        Glyph("forward",16)
                                    }
                                }
                                Rule()
                                LineItem("Camera check",p.camera.withAge(p.cameraAge),"camera")
                                LineItem("Location fix",p.location.withAge(p.locationAge),"location")
                                Spacer(Modifier.height(8.dp))
                                Action(if(p.camera==Band.CHECKING) "Checking…" else "Check again",refreshEnabled,icon="refresh",click=retry)
                                Spacer(Modifier.height(16.dp))
                            }
                            Panel {
                                LineItem("Live corridors","Browse","location"){go(Page.ROADS)}
                                Rule()
                                LineItem("Saved map",if(valid) "NH 65" else "Unavailable","map"){go(Page.MAP)}
                                Rule()
                                LineItem("Voice alerts","Muted","voice"){go(Page.VOICE)}
                                Rule()
                                LineItem("Road reports","Private","report"){go(Page.REPORT)}
                                Rule()
                                LineItem("Highway simulation","NH 65","map"){go(Page.SIMULATION)}
                            }
                        }
                    }
                    val twoPane=spaceClass.current==WidthClass.EXPANDED ||
                        (spaceClass.current==WidthClass.MEDIUM && LocalDensity.current.fontScale<=1.1f)
                    if(twoPane) {
                        Row(horizontalArrangement=Arrangement.spacedBy(24.dp)) {
                            Box(Modifier.weight(.9f)){ summary() }
                            Box(Modifier.weight(1.1f)){ tools() }
                        }
                    } else {
                        summary()
                        tools()
                    }
                }
                page==Page.PHONE -> {
                    if(p.camera==Band.READY || p.camera==Band.STALE) VisionPanel(steady)
                    Panel {
                        LineItem("Rear camera",p.camera.label(),"camera")
                        Rule()
                        LineItem("Location",p.location.label(),"location")
                        Rule()
                        LineItem("Accelerometer",p.acceleration.label(),"motion")
                        Rule()
                        LineItem("Gyroscope",p.rotation.label(),"gyro")
                        Rule()
                        LineItem("Silent playback",p.playback.label(),"play")
                        Rule()
                        LineItem("Thermal status",p.thermal.label(),"heat")
                    }
                    Text("Rear frame · "+p.detail.label,style=Section)
                    Hint("Camera checks expire after 30 seconds. Location fixes expire after 15 seconds.")
                    p.analysisMicros?.let { Hint("Frame analysis · $it µs · Initial thermal status "+p.cameraStartHeat.label()) }
                    Hint("Visibility unknown. A dark or obstructed lens can hide detail. Mount unverified. Braking detection is off.")
                    if(p.location==Band.DENIED || p.location==Band.WEAK)
                        Action("Allow precise location",secondary=true,click=location)
                    if(p.location==Band.OFF) Hint("Location is off in Android settings.")
                    if(p.camera==Band.DENIED) Action("Allow camera checks",secondary=true,click=camera)
                    Action("Check again",refreshEnabled,icon="refresh",click=retry)
                    Hint("Checks run on this phone. Reopening the app repeats permitted checks. Silent playback cannot confirm audibility.")
                    if(BuildConfig.REVIEW_API.isNotEmpty()) {
                        Rule()
                        Text("Optional review",style=Section)
                        if(!used) {
                            Hint("Send four yes/no results for location, camera, motion and playback to Amazon Bedrock in Mumbai. No images or coordinates.")
                            Action("Share flags for review",enabled=p.flags()!=null,secondary=true,click=ask)
                        } else {
                            Text(message,style=Label,modifier=Modifier.semantics { liveRegion=LiveRegionMode.Polite })
                            plan?.cards?.forEach { Text(it.title+" · "+it.note,style=Body) }
                            if(message.contains("pairing")) SelectionContainer { Hint("Pairing fingerprint · $fingerprint") }
                            if(!message.startsWith("Requesting")) Hint("Check again to start a new session.")
                        }
                    }
                }
                page==Page.MAP -> RoadMap(road?.takeIf {valid},direction)
            }
        }
    }
}

@Composable
private fun RoadMap(road:OfflineRoad?,direction:Int?) {
    if(road==null) {
        Text("Road package unavailable or expired",style=Section)
        Hint("No road match or route information is available.")
        return
    }
    Text("Saved map · NH 65",style=Heading)
    Hint("Hydernagar to Patancheru · North up")
    val color=ink
    val grid=MaterialTheme.colorScheme.outlineVariant
    Panel {
        Text("Patancheru",Modifier.padding(top=16.dp),style=Label)
        Canvas(Modifier.fillMaxWidth().height(144.dp).semantics {contentDescription="NH 65 road shape, north up"}) {
            val points=road.geometry
            val left=points.minOf { it.first }
            val right=points.maxOf { it.first }
            val top=points.maxOf { it.second }
            val bottom=points.minOf { it.second }
            val scale=minOf((size.width-32.dp.toPx())/((right-left)*.954),(size.height-32.dp.toPx())/(top-bottom))
            val path=Path()
            for(i in 1..5)drawLine(grid,Offset(i*size.width/6,0f),Offset(i*size.width/6,size.height))
            for(i in 1..3)drawLine(grid,Offset(0f,i*size.height/4),Offset(size.width,i*size.height/4))
            points.forEachIndexed { i,(x,y) ->
                val a=center.x+((x-(left+right)/2)*scale*.954).toFloat()
                val b=center.y-((y-(top+bottom)/2)*scale).toFloat()
                if(i==0)path.moveTo(a,b) else path.lineTo(a,b)
                if(i==0 || i==points.lastIndex)drawCircle(color,5.dp.toPx(),Offset(a,b))
            }
            drawPath(path,color,style=androidx.compose.ui.graphics.drawscope.Stroke(3.dp.toPx(),join=StrokeJoin.Round))
        }
        Text("Hydernagar",Modifier.fillMaxWidth().padding(bottom=16.dp),style=Label,
            textAlign=androidx.compose.ui.text.style.TextAlign.End)
        Rule()
        LineItem("Road length","%.2f km".format(java.util.Locale.ROOT, road.metres/1000.0))
        Rule()
        LineItem("Mapped bends",road.bends.toString())
    }
    Text(when(direction) {
        1 -> "Direction toward Patancheru"
        -1 -> "Direction toward Hydernagar"
        else -> "Road match unavailable"
    },style=Section)
    Hint("Stored road geometry only. Your position is unknown. No verified exits or rest stops.")
    Hint("© OpenStreetMap contributors · ODbL · OSRM")
}
