package org.queuewatch.parked

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import javax.net.ssl.HttpsURLConnection

private fun ByteArray.hex() = joinToString("") { "%02x".format(it) }

class PhonePlanner(private val context: Context) {
    // This is an app-scoped bearer secret, never an AWS credential.
    private val secret: String by lazy {
        val file = File(context.noBackupFilesDir, "review-token")
        if (!file.exists()) file.writeText(ByteArray(32).also { SecureRandom().nextBytes(it) }.hex())
        file.readText().also { check(it.matches(Regex("[0-9a-f]{64}"))) }
    }

    val fingerprint by lazy {
        MessageDigest.getInstance("SHA-256").digest(secret.toByteArray()).hex()
    }

    fun request(flags: Flags): String = exchange("review", flags.wire()) { code, conn ->
        when (code) {
            200 -> Unit
            401 -> throw ReviewError("Phone needs pairing")
            429 -> throw ReviewError("Review limit reached")
            else -> throw ReviewError("Service unavailable")
        }
        conn.inputStream.use { stream ->
            val buffer = StringBuilder()
            while (buffer.length <= 32) {
                val b = stream.read()
                if (b < 0) break
                buffer.append(b.toChar())
            }
            buffer.toString()
        }
    }

    fun contribute(body: String?): Int = exchange("events", body) { code, _ -> code }

    private fun <T> exchange(path: String, payload: String?,
                             read: (Int, HttpsURLConnection) -> T): T {
        val id = BuildConfig.REVIEW_API
        if (id.isEmpty()) throw ReviewError("Service not configured")
        val manager = context.getSystemService(ConnectivityManager::class.java)
        val network = manager.activeNetwork ?: throw ReviewError("Offline")
        val caps = manager.getNetworkCapabilities(network) ?: throw ReviewError("Offline")
        val transport = when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "Mobile data"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_VPN) -> "VPN"
            else -> "Network"
        }
        val url = URL("https://$id.execute-api.ap-south-1.amazonaws.com/$path")
        val connection = network.openConnection(url) as HttpsURLConnection
        try {
            connection.connectTimeout = 3000
            connection.readTimeout = 8500
            connection.instanceFollowRedirects = false
            connection.useCaches = false
            connection.requestMethod = if (payload == null) "DELETE" else "POST"
            connection.setRequestProperty("Content-Type", "application/json")
            connection.setRequestProperty("Authorization", "Bearer $secret")
            if (payload != null) {
                connection.doOutput = true
                val body = payload.toByteArray()
                connection.setFixedLengthStreamingMode(body.size)
                connection.outputStream.use { it.write(body) }
            }
            val code = connection.responseCode
            if (BuildConfig.DEBUG) android.util.Log.i("QWPlan", "$transport · HTTPS $code")
            return read(code, connection)
        } finally {
            connection.disconnect()
        }
    }
}

class ReviewError(val reason: String) : Exception(reason)
