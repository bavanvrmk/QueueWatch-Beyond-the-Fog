package org.queuewatch.parked

import android.Manifest.permission.*
import android.annotation.SuppressLint
import androidx.activity.ComponentActivity
import android.content.pm.PackageManager.*
import android.hardware.*
import android.location.*
import android.media.AudioManager
import android.os.*
import android.os.SystemClock.elapsedRealtime
import kotlin.math.abs
import kotlin.math.sqrt
import kotlin.concurrent.thread

class Monitor(private val c: ComponentActivity, roads: List<Road>, private val publish: (Profile, Road?, Boolean) -> Unit) : SensorEventListener {
    private val grids=listOf("osm","india").mapNotNull { source ->
        runCatching {
            c.assets.openFd("$source.qwr").use { fd ->
                // Use the raw APK channel so the asset offset is applied exactly once.
                java.io.FileInputStream(fd.fileDescriptor).channel.use { channel ->
                    RoadGrid(channel.map(java.nio.channels.FileChannel.MapMode.READ_ONLY,
                        fd.startOffset,fd.length),source)
                }
            }
        }.getOrNull()
    }
    private val match=RoadMatch(roads,grids.map { it::near })
    init {
        // Public map vertices only. This separate matcher never supplies phone readings.
        if(BuildConfig.DEBUG && grids.size==2) {
            val check=RoadMatch(emptyList(),grids.map { it::near })
            for(stamp in listOf(1000L,2000L)) check.update(92.921006,26.014972,3f,stamp,stamp)
            val maps=check.position(2000)?.road?.highway=="NH 27" &&
                grids[1].near(76.824610,34.299440).any { it.highway=="NH 1" }
            android.util.Log.d("QWMap","bothMaps=$maps indexedReportBlocked=${check.current(2000)==null}")
        }
    }
    private var steadySince = 0L
    private val handler = Handler(Looper.getMainLooper())
    private val sensors = c.getSystemService(SensorManager::class.java)
    private val loc = c.getSystemService(LocationManager::class.java)
    private val power = c.getSystemService(PowerManager::class.java)
    private val audio = c.getSystemService(AudioManager::class.java)
    private val camera = CameraProbe(c, handler)
    private var accel = Reading()
    private var gyro = Reading()
    private var moving = false
    private var position = Reading()
    private var output = Reading()
    private var motionUntil = 0L
    private var startTime = 0L
    private var running = false
    private var active = false
    private var epoch = 0
    private var locationListener: LocationListener? = null
    private var access = Band.UNTESTED
    private var cameraStartHeat = Band.UNTESTED
    private val frameGuard = FrameGuard()
    private var cameraPermission = false

    private fun granted(permission: String) = c.checkSelfPermission(permission) == PERMISSION_GRANTED

    private fun observe(type: Int): Reading {
        val s = sensors.getDefaultSensor(type) ?: return Reading(Band.ABSENT)
        return Reading(if (sensors.registerListener(this, s, SensorManager.SENSOR_DELAY_NORMAL))
            Band.CHECKING else Band.NO_SAMPLE)
    }

    override fun onAccuracyChanged(s: Sensor?, accuracy: Int) {}
    override fun onSensorChanged(e: SensorEvent) {
        if (!active) return
        val t = e.timestamp / 1000000
        if (t < startTime) return
        val (x, y, z) = e.values
        val magnitude = sqrt(x*x + y*y + z*z)
        val quality = if (!magnitude.isFinite() || e.accuracy <= SensorManager.SENSOR_STATUS_UNRELIABLE)
            Band.WEAK else Band.READY
        val linear = e.sensor.type == Sensor.TYPE_ACCELEROMETER
        if (if (linear) abs(magnitude - SensorManager.GRAVITY_EARTH) > 1.5f else magnitude > 0.25f) {
            motionUntil = t + 3000
            frameGuard.invalidate()
        }
        if (linear) accel = Reading(quality, t) else gyro = Reading(quality, t)
    }

    private fun locationAccess() = when {
        !c.packageManager.hasSystemFeature(FEATURE_LOCATION) -> Band.ABSENT
        !granted(ACCESS_COARSE_LOCATION) -> Band.DENIED
        !loc.isLocationEnabled -> Band.OFF
        !granted(ACCESS_FINE_LOCATION) -> Band.WEAK
        else -> Band.CHECKING
    }

    @SuppressLint("MissingPermission")
    private fun updateLocation() {
        val next = locationAccess()
        if (next == access) return
        locationListener?.let { loc.removeUpdates(it) }
        locationListener = null
        match.clear()
        access = next
        position = Reading(next)
        if (next != Band.CHECKING) return
        val listener = object : LocationListener {
            override fun onLocationChanged(fix: Location) {
                if (locationListener !== this || !active || locationAccess() != Band.CHECKING) return
                val stamp = fix.elapsedRealtimeNanos / 1000000
                if (stamp < startTime || stamp < (position.time ?: 0L)) return
                val fake = if (Build.VERSION.SDK_INT >= 31) fix.isMock else fix.isFromMockProvider
                // A coarse network update must not replace a recent satellite or fused fix.
                if (!fake && fix.provider=="network" && position.at(elapsedRealtime(),10000L)==Band.READY) return
                val band = locationQuality(fake, if (fix.hasAccuracy()) fix.accuracy else null)
                if (band == Band.READY)
                    match.update(fix.longitude, fix.latitude, fix.accuracy, stamp, elapsedRealtime(),
                        if(fix.hasBearing()) fix.bearing else null,
                        if(fix.hasBearingAccuracy()) fix.bearingAccuracyDegrees else null,
                        if(fix.hasSpeed()) fix.speed else null)
                else match.clear()
                position = Reading(band, stamp)
                if (!fake && fix.hasSpeed()) moving = fix.speed > 0.5f
            }
        }
        locationListener = listener
        val sources = loc.getProviders(true).filter { it == "gps" || it == "network" || it == "fused" }
        val registered = sources.map { provider ->
            runCatching {
                loc.requestLocationUpdates(provider, 2000L, 0f, listener, Looper.getMainLooper())
            }.isSuccess
        }
        if (registered.none { it }) position = Reading(Band.NO_SAMPLE)
    }

    private fun begin() {
        active = true
        startTime = elapsedRealtime()
        accel = observe(Sensor.TYPE_ACCELEROMETER)
        gyro = observe(Sensor.TYPE_GYROSCOPE)
        output = Reading(Band.CHECKING)
        val id = epoch
        thread {
            val result = runCatching { probeOutput(audio) }.getOrDefault(Band.NO_SAMPLE)
            handler.post { if (epoch == id) output = Reading(result, elapsedRealtime()) }
        }
    }

    private fun release() {
        active = false
        epoch++
        sensors.unregisterListener(this)
        locationListener?.let { loc.removeUpdates(it) }
        locationListener = null
        access = Band.UNTESTED
        camera.stop()
        cameraPermission = false
        motionUntil = 0
        match.clear()
        steadySince = 0
    }

    fun destroy() { stop(); camera.destroy() }

    fun start() {
        stop()
        running = true
        tick()
    }

    fun stop() {
        running = false
        handler.removeCallbacksAndMessages(null)
        release()
        publish(Profile(), null, false)
    }

    private fun tick() {
        if (!running) return
        val heat = thermalQuality(runCatching { power.currentThermalStatus }.getOrDefault(-1))
        if (heat != Band.READY && heat != Band.WARM) {
            if (active) release()
            publish(Profile(thermal = heat), null, false)
        } else {
            if (!active) begin()
            updateLocation()
            val available = c.packageManager.hasSystemFeature(FEATURE_CAMERA_ANY)
            val allowed = available && granted(CAMERA)
            if (allowed != cameraPermission) {
                if (allowed) {
                    cameraStartHeat = heat
                    frameGuard.reset()
                    camera.start()
                } else camera.stop()
                cameraPermission = allowed
            }
            val now = elapsedRealtime()
            fun sample(r: Reading, ttl: Long) =
                if (r.band == Band.CHECKING && now - startTime > ttl) Band.NO_SAMPLE else r.at(now, ttl)
            if (moving || now < motionUntil) frameGuard.invalidate()
            val profile = Profile(
                cameraStartHeat = if(allowed) cameraStartHeat else Band.UNTESTED,
                location = sample(position, LOCATION_TTL_MS),
                locationAge = position.ageSeconds(now, LOCATION_TTL_MS),
                cameraAge = if (allowed) camera.result.ageSeconds(now, CAMERA_TTL_MS) else null,
                camera = when {
                    !available -> Band.ABSENT
                    !allowed -> Band.DENIED
                    else -> camera.result.at(now, CAMERA_TTL_MS)
                },
                moving = moving,
                highway = match.position(now),
                matchHint = if(grids.size<2 && match.position(now)==null)
                    "One or more India road maps could not be loaded." else match.hint(now),
                detail = when {
                    !allowed || camera.result.at(now, CAMERA_TTL_MS) != Band.READY -> Detail.UNKNOWN
                    else -> frameGuard.read(camera.detail, sample(accel, 2000), sample(gyro, 2000))
                },
                analysisMicros = camera.analysisMicros?.takeIf { allowed && camera.result.at(now, CAMERA_TTL_MS) == Band.READY },
                acceleration = sample(accel, 2000),
                rotation = sample(gyro, 2000),
                playback = sample(output, 30000),
                thermal = heat,
                mount = if (now < motionUntil) Mount.UNSTEADY else Mount.UNVERIFIED
            )
            if (profile.moving || profile.mount != Mount.UNVERIFIED || profile.acceleration != Band.READY ||
                profile.rotation != Band.READY || heat != Band.READY) steadySince = 0L
            else if (steadySince == 0L) steadySince = now
            publish(profile, match.current(now), steadySince != 0L && now - steadySince >= 4000)
        }
        handler.postDelayed(::tick, 500)
    }
}
