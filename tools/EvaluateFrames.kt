// Desktop-only evaluation of the exact CameraX luminance baseline.
// No training, camera access, individual results or image exports.
import org.queuewatch.parked.*
import java.io.File
import java.nio.ByteBuffer
import javax.imageio.ImageIO

fun main() {
    ImageIO.setUseCache(false)
    val folder = File(".local/validation-frames")
    val samples = File(folder, "samples.txt").readLines()
    require(samples.isNotEmpty() && samples.distinct().size == samples.size)
    val results = sortedMapOf<String, MutableList<Detail>>()
    val times = mutableListOf<Long>()
    for (name in samples) {
        require(name.matches(Regex("[A-Za-z_]+-[0-9_]+[.]rgb")))
        val image = requireNotNull(ImageIO.read(File(folder,name)))
        val w = image.width
        val h = image.height
        val bytes = ByteBuffer.allocate(w*h)
        for (j in 0 until h) for (i in 0 until w) {
            val rgb = image.getRGB(i,j)
            val luma = (77*(rgb shr 16 and 255)+150*(rgb shr 8 and 255)+29*(rgb and 255)) shr 8
            bytes.put(j*w+i,luma.toByte())
        }
        val start = System.nanoTime()
        val result = frameDetail(bytes,w,h,w,1)
        times.add(System.nanoTime()-start)
        results.getOrPut(name.substringBefore("-")) { mutableListOf() }.add(result)
    }
    for ((label, rows) in results)
        println("$label n=${rows.size} " + Detail.entries.joinToString(" ") { d -> "$d=${rows.count{it==d}}" })
    times.sort()
    println("Desktop analysis only, microseconds p50=${times[(times.size-1)/2]/1000} p95=${times[(times.size*95-1)/100]/1000}")
}
