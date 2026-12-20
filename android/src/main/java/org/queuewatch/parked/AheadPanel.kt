package org.queuewatch.parked

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.*
import java.util.Locale

private fun TrafficView.destination()=road.highway+" → "+road.endpoint(dir)
private fun TrafficView.range()=when {
    fix==null -> "Full stretch preview"
    aheadMetres<=margin -> "End of mapped stretch"
    aheadMetres<1000 -> "Next ${aheadMetres.toInt()} m"
    else -> "Next %.1f km".format(Locale.ROOT,aheadMetres/1000)
}

private fun Traffic.readout()=when {
    fixCount==0 -> "No matching buses"
    medianKph==null -> "Positions only"
    else -> "%.1f km/h".format(Locale.ROOT,medianKph)
}

@Composable
internal fun PassiveSummary(view:TrafficView,t:Traffic?,loading:Boolean,now:Long,online:Boolean) {
    // No controls, instructions, alerts or speed recommendations while moving.
    Panel {
        Column(Modifier.padding(vertical=16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
            Text(view.destination(),style=Section)
            Text(when {
                view.aheadMetres<=view.margin -> "End of mapped stretch"
                view.road.indexed -> "Bus speeds unavailable"
                t==null -> if(loading) "Checking bus data…" else "Traffic unavailable"
                t.medianKph!=null -> t.readout()+" · median bus speed"
                else -> t.readout()
            },style=Label)
            if(t!=null && t.speedCount>0) Hint(t.speedCount.toString()+if(t.speedCount==1) " bus" else " buses")
            PolicePanel(view,now,online)
            Hint(view.range()+" · Controls paused")
        }
    }
}

@Composable
internal fun RoadStatus(status:Notice,p:Profile,traffic:Traffic?=null,now:Long=0,
                        loading:Boolean=false,view:TrafficView?=null) {
    Surface(shape=rounding,modifier=Modifier.fillMaxWidth(),
        color=MaterialTheme.colorScheme.surfaceContainerHigh,
        border=BorderStroke(Dp.Hairline,MaterialTheme.colorScheme.outlineVariant)) {
        Column {
            Column(Modifier.padding(16.dp),verticalArrangement=Arrangement.spacedBy(4.dp)) {
                when {
                    status==Notice.PAUSED && view==null -> {
                        Text("Checks paused",style=Heading)
                        Hint(if(p.moving || p.mount==Mount.UNSTEADY) "Motion detected. Use only while parked."
                            else "Waiting for the phone to be ready.")
                    }
                    view==null && p.highway!=null -> {
                        Text(p.highway.road.label,style=Section)
                        Hint("Direction unknown. Choose a destination while parked.")
                    }
                    view==null -> {
                        Text(when(p.location) {
                            Band.DENIED, Band.OFF, Band.ABSENT -> "Location unavailable"
                            Band.CHECKING, Band.UNTESTED -> "Finding highway…"
                            Band.READY -> "No highway match"
                            else -> "Waiting for GPS"
                        },style=Heading)
                        Hint(when(p.location) {
                            Band.DENIED -> "Allow precise location in Details to match your road."
                            Band.OFF -> "Location is off in Android settings."
                            Band.READY -> p.matchHint
                            else -> "Traffic ahead needs a recent, accurate location."
                        })
                    }
                    else -> {
                        Text(view.destination(),style=Section)
                        Hint(when {
                            view.fix==null -> "Preview from "+view.road.endpoint(-view.dir)
                            view.fix.dir==null -> "Direction selected · "+view.range()
                            else -> "GPS direction · "+view.range()
                        })
                        Spacer(Modifier.height(4.dp))
                        when {
                            view.fix!=null && view.aheadMetres<=view.margin -> Hint("No remaining coverage ahead.")
                            view.road.indexed -> Hint("No bus feed for this section.")
                            status==Notice.OFFLINE -> Text("Offline",style=Heading)
                            traffic==null -> Text(if(loading) "Checking traffic…" else "No fresh feed",style=Heading)
                            else -> {
                                Text(traffic.readout(),style=Heading)
                                if(traffic.speedCount>0) {
                                    val count=traffic.speedCount
                                    Text("Median bus speed · $count "+if(count==1) "bus" else "buses",style=Body)
                                } else Hint(if(traffic.fixCount==0) "Traffic conditions unknown." else "${traffic.fixCount} positions without speed.")
                                Hint("${view.road.network.name} · feed updated ${now-traffic.sourceAt}s ago")
                            }
                        }
                    }
                }
            }
            Row(Modifier.fillMaxWidth().background(Color(0xff1d1d1d)).padding(horizontal=16.dp,vertical=8.dp),
                verticalAlignment=Alignment.CenterVertically) {
                Text("Visibility unknown",style=Small,color=Color.White,modifier=Modifier.weight(1f))
                Spacer(Modifier.width(8.dp))
                Text("Parked use only",style=Small,color=Color(0xffdddddd))
            }
        }
    }
}
