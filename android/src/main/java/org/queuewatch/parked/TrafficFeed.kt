package org.queuewatch.parked

import android.util.JsonReader
import android.util.JsonToken
import java.io.BufferedReader
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive

private fun epoch()=System.currentTimeMillis()/1000

private inline fun JsonReader.fields(block:(String)->Unit) {
    beginObject()
    while (hasNext()) block(nextName())
    endObject()
}

private fun JsonReader.numberOrNull(): Double? {
    if (peek()==JsonToken.NUMBER) return nextDouble()
    skipValue()
    return null
}

private fun JsonReader.timestamp(): Long {
    if (peek()==JsonToken.NUMBER || peek()==JsonToken.STRING) return nextString().toLongOrNull() ?: 0
    skipValue()
    return 0
}

private fun JsonReader.bus(batch:BusBatch,now:Long) {
    var id=""
    var time=0L
    var lon=Double.NaN
    var lat=Double.NaN
    var speed:Double?=null
    var bearing:Double?=null
    fields { field ->
        if (field=="vehicle" && peek()==JsonToken.BEGIN_OBJECT) fields { key ->
            when {
                key=="timestamp" -> time=timestamp()
                key=="vehicle" && peek()==JsonToken.BEGIN_OBJECT -> fields {
                    if (it=="id" && peek()==JsonToken.STRING) id=nextString() else skipValue()
                }
                key=="position" && peek()==JsonToken.BEGIN_OBJECT -> fields {
                    when(it) {
                        "longitude" -> lon=numberOrNull() ?: Double.NaN
                        "latitude" -> lat=numberOrNull() ?: Double.NaN
                        "speed" -> speed=numberOrNull()
                        "bearing" -> bearing=numberOrNull()
                        else -> skipValue()
                    }
                }
                else -> skipValue()
            }
        } else skipValue()
    }
    batch.add(id,BusFix(time,lon,lat,speed,bearing),now)
}

private suspend fun direct(reader:BufferedReader, road:Road): BusWindow? {
    val batch=BusBatch()
    var header=0L
    var entities=false
    val context=currentCoroutineContext()
    JsonReader(reader).use { json ->
        json.fields { key ->
            when (key) {
                "header" -> json.fields {
                    if(it=="timestamp") header=json.timestamp() else json.skipValue()
                }
                "entity" -> {
                    require(!entities)
                    entities=true
                    json.beginArray()
                    var rows=0
                    while(json.hasNext()) {
                        context.ensureActive()
                        require(++rows<=50000)
                        json.bus(batch,epoch())
                    }
                    json.endArray()
                }
                else -> json.skipValue()
            }
        }
        require(entities && json.peek()==JsonToken.END_DOCUMENT)
    }
    val now=epoch()
    return batch.project(header,now,road.axis)
}

// The regional feed is downloaded without phone coordinates, direction or pairing credentials.
internal suspend fun readTraffic(road:Road): BusWindow? {
    val url="https://maps.reclaim.city/${road.network.path}/rt/vehicle_positions.json"
    val conn=URL(url).openConnection() as HttpsURLConnection
    try {
        conn.connectTimeout=6000
        conn.readTimeout=10000
        conn.instanceFollowRedirects=false
        conn.useCaches=false
        if(conn.responseCode!=200) return null
        return conn.inputStream.bufferedReader().use { direct(it,road) }
    } finally { conn.disconnect() }
}
