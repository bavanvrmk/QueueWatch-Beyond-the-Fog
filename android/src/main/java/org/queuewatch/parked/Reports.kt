package org.queuewatch.parked

import android.util.Log
import androidx.compose.ui.Alignment
import androidx.compose.ui.semantics.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.selection.selectable
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun Reports(profile: Profile, road: Road?, steady: Boolean, planner: PhonePlanner, back: () -> Unit) {
    val scope = rememberCoroutineScope()
    var kind by remember { mutableStateOf(EventKind.CHECK) }
    var busy by remember { mutableStateOf(false) }
    var result by remember { mutableStateOf("") }
    val event = observation(kind, profile, steady, road)
    var consent by remember(event) { mutableStateOf(false) }
    BackHandler { if (!busy) back() }

    fun submit(item: RoadEvent?) {
        if (busy || (item != null && !consent)) return
        consent = false
        busy = true
        result = if (item == null) "Removing report…" else "Sending privately…"
        val body = item?.wire(System.currentTimeMillis() / 300000)
        scope.launch {
            val status = withContext(Dispatchers.IO) {
                runCatching { planner.contribute(body) }.getOrDefault(0)
            }
            busy = false
            result = when (status) {
                201 -> "Received privately · one report, no public alert."
                204 -> "Deleted and revoked · this window is blocked."
                409 -> "Duplicate or revoked · no new report stored."
                401 -> "Phone needs pairing."
                422 -> "Window expired or report rejected. Check the phone clock."
                429 -> "Too many requests. Please wait before trying again."
                else -> if (item == null) "Deletion unconfirmed. Retry when online."
                        else "Delivery unconfirmed. No automatic retry. Use Delete to withdraw."
            }
            if (BuildConfig.DEBUG) Log.i("QWEvents", "HTTP $status · consent off")
        }
    }

    val paused = profile.moving || profile.mount == Mount.UNSTEADY || profile.mode == Mode.PAUSED
    LaunchedEffect(paused) { if (paused) consent=false }
    val paired = BuildConfig.REVIEW_API.isNotEmpty()
    Screen(Page.REPORT,back,locked=busy) {
        if(result.isNotEmpty()) Text(result,style=Section,modifier=Modifier.semantics {liveRegion=LiveRegionMode.Polite})
        if(!paired) {
            Text("Private service unavailable",style=Section)
            Hint("This build has no reporting endpoint. Nothing can be sent.")
        } else if(paused) {
            Text("Reporting paused",style=Section)
            Hint("Use only while parked. You can still withdraw a previous report.")
        } else {
            Hint("Private pilot · No public alerts")
            Text("What did you observe?",style=Section)
            Panel {
                EventKind.entries.forEachIndexed { index,option ->
                    if(index>0) Rule()
                    val selected=option==kind
                    val allowed= !busy && (option==EventKind.CHECK || road!=null)
                    Row(Modifier.fillMaxWidth().heightIn(min=56.dp).selectable(selected=selected,
                        enabled=allowed, role=Role.RadioButton, onClick={kind=option;result="";consent=false})
                        .padding(vertical=8.dp),verticalAlignment=Alignment.CenterVertically) {
                        Text(option.label,modifier=Modifier.weight(1f),style=if(selected) Label else Body,
                            color=if(allowed) ink else secondaryInk)
                        if(selected) Glyph("tick",20)
                    }
                }
            }
            if(road==null) Hint("No confirmed corridor. Only the sensor check is available.")
            Text(when {
                !steady -> "Waiting for four seconds of steady readings."
                event==null -> "Needs a cool phone and two accurate fixes on a supported road."
                kind==EventKind.CHECK -> "Fix quality · ${event.fix}. No road or hazard sent."
                else -> "You observed this on ${road?.label}. Fix quality is good."
            },style=Label)
            Hint("One report per five minutes. The service can link it to this phone. No coordinates or images.")
            Rule()
            Row(Modifier.fillMaxWidth().heightIn(min=48.dp).toggleable(value=consent,role=Role.Checkbox,
                enabled= !busy && event!=null,onValueChange={consent=it}),verticalAlignment=Alignment.CenterVertically) {
                Box(Modifier.size(24.dp).border(1.dp,ink,RoundedCornerShape(6.dp)),
                    contentAlignment=Alignment.Center){ if(consent) Glyph("tick",16) }
                Spacer(Modifier.width(16.dp))
                Text("Allow this report once",style=Label)
            }
            Action("Send private report",enabled=consent && event!=null && !busy) { event?.let { submit(it) } }
        }
        if(paired) {
            Action("Delete and revoke",enabled= !busy,secondary=true) { submit(null) }
            Hint("Deletion withdraws recent reports and blocks this window. Expired data may take days to clear from storage.")
        }
        Hint("© OpenStreetMap contributors · ODbL")
    }
}
