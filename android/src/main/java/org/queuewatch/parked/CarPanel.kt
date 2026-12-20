package org.queuewatch.parked

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.*

@Composable
internal fun CarPanel(view:TrafficView,now:Long) {
    val slice=view.slice()
    if(slice==null) {
        Hint("Too little mapped road remains for a car estimate.")
        return
    }
    key(view.road.id,view.dir,view.fix==null,slice.start) {
        var open by remember { mutableStateOf(false) }
        if(!open) {
            Action("Check car traffic",secondary=true) { open=true }
        } else CarForm(view,slice,now) { open=false }
    }
}

@Composable
private fun CarForm(view:TrafficView,slice:RouteSlice,now:Long,close:()->Unit) {
    var provider by remember { mutableStateOf(Provider.AWS) }
    var token by remember(provider) { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var failed by remember(provider) { mutableStateOf(false) }
    var result by remember(provider) { mutableStateOf<CarReading?>(null) }
    val scope=rememberCoroutineScope()
    Panel {
        Spacer(Modifier.height(12.dp))
        Text(provider.label,style=Section)
        val info=if(provider==Provider.AWS) "Sends two road points for a departure-time estimate."
            else "Sends the section midpoint for a nearby speed estimate."
        Hint(info+if(view.fix!=null) " These reveal your approximate area." else " Uses the preview only.")
        Hint("One request per tap. Charges may apply. Use a restricted API key. Cleared on send or close.")
        OutlinedTextField(value=token,onValueChange={ token=it.trim().take(1024) },
            label={Text("Provider API key")},singleLine=true,enabled=!busy,
            keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password),
            visualTransformation=PasswordVisualTransformation(),modifier=Modifier.fillMaxWidth())
        Spacer(Modifier.height(8.dp))
        Action(if(busy) "Requesting…" else "Send to "+provider.label,!busy && token.isNotBlank()) {
            busy=true
            result=null
            failed=false
            val credential=token
            token=""
            scope.launch {
                try {
                    result=withContext(Dispatchers.IO) { fetchCars(provider,credential,view.road,slice) }
                } catch(e:CancellationException) { throw e }
                catch(e:Exception) { failed=true }
                finally { busy=false }
            }
        }
        if(failed) Hint("No usable response. Check key, coverage or connection.")
        result?.let { r ->
            if(now-r.at in 0L..59L) {
                Text(r.title,style=Section)
                Hint(r.detail+" · Requested ${now-r.at}s ago")
            } else Hint("Estimate expired.")
        }
        val other=if(provider==Provider.AWS) Provider.TOMTOM else Provider.AWS
        Action("Use "+other.label,!busy,secondary=true) { provider=other }
        Action("Close",secondary=true,click=close)
        Spacer(Modifier.height(8.dp))
    }
}
