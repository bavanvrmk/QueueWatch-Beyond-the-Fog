package org.queuewatch.parked

import androidx.compose.runtime.*
import kotlinx.coroutines.*

@Composable
internal fun PolicePanel(view:TrafficView,now:Long,online:Boolean) {
    if(view.aheadMetres<=view.margin) return
    val city=view.region() ?: return
    var data by remember(city,online) { mutableStateOf<Bulletins?>(null) }
    var loading by remember(city,online) { mutableStateOf(true) }
    LaunchedEffect(city,online) {
        while(online && isActive) {
            data=withContext(Dispatchers.IO) {
                try { readPolice(city) }
                catch(e:CancellationException) { throw e }
                catch(e:Exception) { null }
            }
            loading=false
            delay(300000L)
        }
    }
    val count=data?.count(view,now)
    val age=data?.let { (now-it.updated)/60 }
    val name=city.id.replaceFirstChar { it.uppercase() }
    Hint(when {
        !online -> "Police feed offline"
        loading -> "Checking $name police reports…"
        count==null -> "No fresh $name police feed"
        else -> "$name police · $count "+(if(count==1) "report" else "reports")+" within 175 m of "+
            (if(view.fix==null) "this stretch" else "the section ahead")+
            " · Feed age $age min. Direction unverified."
    })
}
