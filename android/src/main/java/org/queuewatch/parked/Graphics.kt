package org.queuewatch.parked

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.LocalContentColor
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

private val icons=mapOf(
    "brand" to "M1 21L9 3H11L6 21Z M13 3H15L23 21H18Z M11.4 9H12.6L13 13H11Z M11 16H13L13.5 21H10.5Z",
    "moon" to "M21 13.2C20.4 18.1 16 21.6 11.1 21C6.1 20.4 2.5 15.9 3.1 11C3.6 6.9 6.9 3.6 11 3C8 9.7 14.4 16 21 13.2Z",
    "sun" to "M12 7A5 5 0 1 0 12 17A5 5 0 1 0 12 7 M12 1V3 M12 21V23 M1 12H3 M21 12H23 M4 4L5.5 5.5 M18.5 18.5L20 20 M4 20L5.5 18.5 M18.5 5.5L20 4",
    "forward" to "M9 5L16 12L9 19",
    "back" to "M20 12H4 M11 5L4 12L11 19",
    "refresh" to "M20 9A8.4 8.4 0 1 0 20 15 M20 3V9H14",
    "camera" to "M3 7H7L9 4H15L17 7H21Q22 7 22 9V18Q22 20 20 20H4Q2 20 2 18V9Q2 7 3 7Z M12 9A4 4 0 1 0 12 17A4 4 0 1 0 12 9Z",
    "location" to "M20 10C20 15 12 22 12 22S4 15 4 10A8 8 0 1 1 20 10Z M12 7A3 3 0 1 0 12 13A3 3 0 1 0 12 7Z",
    "voice" to "M3 10V14 M7.5 6V18 M12 2V22 M16.5 7V17 M21 10V14",
    "report" to "M5 22V3 M5 4C10 0 14 8 20 4V15C14 19 10 11 5 15",
    "map" to "M2 6L9 3L15 6L22 3V18L15 21L9 18L2 21Z M9 3V18 M15 6V21",
    "tick" to "M4 12L10 18L20 6",
    "motion" to "M2 12H7L10 4L14 20L17 12H22",
    "gyro" to "M3 12A9 5 0 1 0 21 12A9 5 0 1 0 3 12 M12 3A5 9 0 1 0 12 21A5 9 0 1 0 12 3",
    "play" to "M8 5L19 12L8 19Z",
    "heat" to "M10 13V5A2 2 0 1 1 14 5V13A4.5 4.5 0 1 1 10 13Z M12 16V18"
)

@Composable
fun Glyph(name:String,dp:Int=24,tint:Color=LocalContentColor.current) {
    val path=remember(name){PathParser().parsePathString(icons.getValue(name)).toPath()}
    Canvas(Modifier.size(dp.dp)) {
        scale(size.width/24f,size.height/24f,pivot=androidx.compose.ui.geometry.Offset.Zero) {
            drawPath(path,tint,style=if(name=="brand") Fill else Stroke(1.8f,cap=StrokeCap.Round,join=StrokeJoin.Round))
        }
    }
}
