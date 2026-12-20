package org.queuewatch.parked

import android.graphics.Color as BarColor
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*

enum class Page(val title: String) {
    HOME("QueueWatch"), ROADS("Live corridors"), SIMULATION("Simulation"), PHONE("Phone check"), MAP("Offline road"), VOICE("Voice alerts"), REPORT("Road reports")
}
enum class WidthClass { COMPACT, MEDIUM, EXPANDED }
fun widthClass(width: Int) = when {
    width < 600 -> WidthClass.COMPACT
    width < 840 -> WidthClass.MEDIUM
    else -> WidthClass.EXPANDED
}

val ink @Composable get() = MaterialTheme.colorScheme.onSurface
val secondaryInk @Composable get() = MaterialTheme.colorScheme.onSurfaceVariant
val rounding = RoundedCornerShape(12.dp)
val Heading = TextStyle(fontSize=24.sp,lineHeight=32.sp,fontWeight=FontWeight.SemiBold,letterSpacing=(-0.6).sp)
val Section = TextStyle(fontSize=18.sp,lineHeight=24.sp,fontWeight=FontWeight.SemiBold,letterSpacing=(-0.3).sp)
val Body = TextStyle(fontSize=15.sp,lineHeight=20.sp)
val Label = Body.copy(fontWeight=FontWeight.Medium)
val Small = TextStyle(fontSize=13.sp,lineHeight=20.sp)
private val nightMode = staticCompositionLocalOf { false }
val night @Composable get() = nightMode.current
private val paletteToggle = staticCompositionLocalOf<()->Unit> { {} }
val spaceClass = staticCompositionLocalOf { WidthClass.COMPACT }

@Composable
fun ComponentActivity.QueueTheme(content: @Composable ()->Unit) {
    val prefs = remember { getSharedPreferences("appearance", android.content.Context.MODE_PRIVATE) }
    val system = isSystemInDarkTheme()
    var dark by remember { mutableStateOf(prefs.getBoolean("night",system)) }
    DisposableEffect(dark) {
        val style = if (dark) SystemBarStyle.dark(BarColor.TRANSPARENT)
            else SystemBarStyle.light(BarColor.TRANSPARENT,BarColor.TRANSPARENT)
        enableEdgeToEdge(statusBarStyle=style,navigationBarStyle=style)
        onDispose {}
    }
    @Composable fun tone(day: Int,night: Int): Color {
        val v = if (dark) night else day
        return animateColorAsState(Color(v,v,v),tween(150,easing=FastOutSlowInEasing),label="Tone").value
    }
    val bg=tone(247,14)
    val fg=tone(20,244)
    val muted=tone(89,177)
    val tile=tone(255,28)
    val line=tone(194,71)
    val inverse=tone(255,12)
    val colors=(if(dark) darkColorScheme() else lightColorScheme()).copy(
        primary=fg,onPrimary=inverse,secondary=fg,onSecondary=inverse,
        background=bg,onBackground=fg,surface=bg,onSurface=fg,
        surfaceContainer=tile,surfaceContainerHigh=tone(234,42),surfaceVariant=tile,
        onSurfaceVariant=muted,outline=line,outlineVariant=line,surfaceTint=fg,
        primaryContainer=tile,onPrimaryContainer=fg,secondaryContainer=tile,onSecondaryContainer=fg,
        error=fg,onError=inverse)
    MaterialTheme(colorScheme=colors, typography=Typography(bodyLarge=Body,bodyMedium=Body,labelLarge=Label)) {
        Surface(Modifier.fillMaxSize()) {
            BoxWithConstraints(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).imePadding(),
                contentAlignment=Alignment.TopCenter) {
                val size=widthClass(maxWidth.value.toInt())
                CompositionLocalProvider(nightMode provides dark,spaceClass provides size,
                    paletteToggle provides { dark = !dark; prefs.edit().putBoolean("night",dark).apply() }) {
                    content()
                }
            }
        }
    }
}

@Composable
fun Screen(page: Page, back: (() -> Unit)?=null, locked: Boolean=false, body: @Composable ColumnScope.()->Unit) {
    val size=spaceClass.current
    val pad=if(size==WidthClass.COMPACT) 16.dp else 32.dp
    val width=if(page==Page.HOME) 1120.dp else 688.dp
    val alpha=remember(page) { Animatable(0.65f) }
    LaunchedEffect(page) { alpha.animateTo(1f,tween(150,easing=FastOutSlowInEasing)) }
    Column(Modifier.widthIn(max=width).fillMaxSize().padding(horizontal=pad)) {
        Row(Modifier.fillMaxWidth().heightIn(min=64.dp),verticalAlignment=Alignment.CenterVertically) {
            if(back!=null) {
                IconButton(back,enabled= !locked, modifier=Modifier.size(48.dp).semantics {contentDescription="Back"}) {
                    Glyph("back")
                }
            } else {
                Glyph("brand",28)
                Spacer(Modifier.width(8.dp))
            }
            Text(page.title,Modifier.weight(1f).semantics {heading()},style=Heading.copy(fontSize=21.sp))
            val toggle=paletteToggle.current
            val action=if(night) "Use day mode" else "Use night mode"
            IconButton(toggle,enabled= !locked,modifier=Modifier.size(48.dp).semantics {contentDescription=action}) {
                Glyph(if(night) "sun" else "moon")
            }
        }
        key(page) {
            Column(Modifier.fillMaxWidth().weight(1f).verticalScroll(rememberScrollState())
                .graphicsLayer { this.alpha=alpha.value }.padding(top=8.dp,bottom=24.dp),
                verticalArrangement=Arrangement.spacedBy(16.dp),content=body)
        }
    }
}

@Composable
fun Panel(body: @Composable ColumnScope.()->Unit) {
    Surface(Modifier.fillMaxWidth(),shape=rounding,color=MaterialTheme.colorScheme.surfaceContainer,
        tonalElevation=1.dp,border=BorderStroke(Dp.Hairline,MaterialTheme.colorScheme.outlineVariant)) {
        Column(Modifier.padding(horizontal=16.dp),content=body)
    }
}

@Composable
fun Rule() = HorizontalDivider(thickness=Dp.Hairline,color=MaterialTheme.colorScheme.outlineVariant)

@Composable
fun Hint(text:String) = Text(text,style=Small,color=secondaryInk)

@Composable
fun Action(text:String,enabled:Boolean=true,secondary:Boolean=false,icon:String?=null,click:()->Unit) {
    val shape=RoundedCornerShape(8.dp)
    val tint=if(secondary) ink else MaterialTheme.colorScheme.onPrimary
    val fill=if(secondary) MaterialTheme.colorScheme.surfaceContainer else ink
    Surface(onClick=click,enabled=enabled,modifier=Modifier.fillMaxWidth().heightIn(min=48.dp),
        shape=shape,color=if(enabled) fill else MaterialTheme.colorScheme.surfaceContainerHigh,
        contentColor=if(enabled) tint else secondaryInk,
        border=if(secondary) BorderStroke(Dp.Hairline,MaterialTheme.colorScheme.outline) else null) {
        Row(Modifier.padding(horizontal=16.dp,vertical=12.dp),horizontalArrangement=Arrangement.Center,
            verticalAlignment=Alignment.CenterVertically) {
            if(icon!=null) { Glyph(icon,20); Spacer(Modifier.width(8.dp)) }
            Text(text,style=Label)
        }
    }
}

@Composable
fun LineItem(name:String, value:String, icon:String?=null, click:(()->Unit)?=null) {
    val compact=LocalDensity.current.fontScale>1.2f
    Row(Modifier.fillMaxWidth().heightIn(min=if(click==null) 48.dp else 56.dp)
        .then(if(click!=null) Modifier.clickable(role=Role.Button,onClick=click) else Modifier)
        .padding(vertical=8.dp),verticalAlignment=Alignment.CenterVertically) {
        if(icon!=null) { Glyph(icon,20); Spacer(Modifier.width(16.dp)) }
        if(compact) {
            Column(Modifier.weight(1f)) { Text(name,style=Label); if(value.isNotEmpty()) Hint(value) }
        } else {
            Text(name,Modifier.weight(1f),style=Label)
            Spacer(Modifier.width(8.dp))
            if(value.isNotEmpty()) Text(value,style=Small,color=secondaryInk)
        }
        if(click!=null) { Spacer(Modifier.width(8.dp)); Glyph("forward",16,secondaryInk) }
    }
}
