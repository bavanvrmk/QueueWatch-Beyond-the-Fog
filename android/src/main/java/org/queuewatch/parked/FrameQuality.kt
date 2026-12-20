package org.queuewatch.parked

import java.nio.ByteBuffer
import kotlin.math.abs
import kotlin.math.sqrt

enum class Detail(val label: String) {
    UNKNOWN("Unknown"), MOTION("Unsteady mount"), DARK("Very dark"),
    GLARE("Bright clipping · cause unknown"), FLAT("Uniform frame · cause unknown"),
    LIMITED("Low detail · cause unknown"), TEXTURE("Visible texture · range unknown")
}

// Sample only the luminance plane. A single frame cannot distinguish rain,
// condensation, a dirty lens and fog. Never convert contrast into a distance.
fun frameDetail(y: ByteBuffer, width: Int, height: Int, stride: Int, pixel: Int): Detail {
    if (width < 64 || height < 48 || pixel < 1 || stride < width * pixel) return Detail.UNKNOWN
    val start = y.position()
    if (start.toLong() + (height-1L)*stride + (width-1L)*pixel >= y.limit()) return Detail.UNKNOWN
    var sum = 0.0
    var squares = 0.0
    var clipped = 0
    var edges = 0
    val previous = IntArray(64)
    for (row in 0 until 48) {
        var left = 0
        for (col in 0 until 64) {
            val index = start + (row*height/48)*stride + (col*width/64)*pixel
            val v = y.get(index).toInt() and 255
            sum += v
            squares += v*v
            if (v >= 232) clipped++
            if (col > 0 && abs(v-left) >= 20) edges++
            if (row > 0 && abs(v-previous[col]) >= 20) edges++
            previous[col] = v
            left = v
        }
    }
    val n = 64*48
    val mean = sum/n
    val contrast = sqrt((squares/n - mean*mean).coerceAtLeast(0.0))
    return when {
        mean < 35 -> Detail.DARK
        clipped > n/5 -> Detail.GLARE
        contrast < 4 -> Detail.FLAT
        contrast < 22 || edges < n/15 -> Detail.LIMITED
        else -> Detail.TEXTURE
    }
}
