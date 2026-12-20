package org.queuewatch.parked

import android.util.Log
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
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
    val mint = Color(0xff81ebc4)
    val muted = Color(0xffb1c1ca)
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

    Column(Modifier.fillMaxSize().background(Color(0xff09151d)).safeDrawingPadding()
        .verticalScroll(rememberScrollState()).padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        TextButton(back, enabled = !busy) { Text("‹  Phone check") }
        Text("Road reports", color = Color.White, fontSize = 30.sp, fontWeight = FontWeight.Bold)
        Text("Private pilot · only while parked. No public alerts.", color = mint)
        if (result.isNotEmpty()) Text(result, color = Color(0xffffca82))
        Column(Modifier.fillMaxWidth().background(Color(0xff142631), RoundedCornerShape(16.dp))
            .padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(kind.label, color = Color.White, fontWeight = FontWeight.Bold)
            Text(when {
                !steady -> "Waiting for 4 seconds of steady motion sensor readings."
                event == null -> "Needs a cool phone and two accurate fixes on a supported road."
                kind == EventKind.CHECK -> "Steady sensors · fix quality: ${event.fix}. No road or hazard sent."
                else -> "You observed this on ${road?.label}. Fix quality: good."
            }, color = muted)
            Text("Shared once in this 5-minute window. The server can link requests to your paired phone. No coordinates or images.", color = muted, fontSize = 14.sp)
        }
        Row(Modifier.fillMaxWidth(), verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
            Checkbox(consent, { consent = it }, enabled = !busy && event != null)
            Text("Allow this report once", color = Color.White)
        }
        Button({ event?.let { submit(it) } }, Modifier.fillMaxWidth(), enabled = consent && event != null && !busy) {
            Text("Send private report")
        }
        OutlinedButton({ submit(null) }, Modifier.fillMaxWidth(), enabled = !busy) {
            Text("Delete and revoke")
        }
        Text("Sharing resets after sending. Delete removes recent reports and blocks this window. Expired data may take days to clear from storage.", color = muted, fontSize = 13.sp)
        HorizontalDivider()
        Text("What did you observe?", color = Color.White, fontWeight = FontWeight.Bold)
        Text(road?.label ?: "No confirmed corridor. Only the private check is available.", color = muted)
        EventKind.entries.forEach { option ->
            OutlinedButton({ kind = option; result = ""; consent = false }, Modifier.fillMaxWidth(),
                enabled = !busy && (option == EventKind.CHECK || road != null)) {
                Text((if (option == kind) "✓  " else "") + option.label)
            }
        }
        Text("Road data © OpenStreetMap contributors · ODbL", color = muted, fontSize = 12.sp)
    }
}
