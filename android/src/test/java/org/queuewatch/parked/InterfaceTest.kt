package org.queuewatch.parked

import java.io.File
import org.junit.Assert.*
import org.junit.Test

class InterfaceTest {
    @Test fun windowClassUsesAvailableWidth() {
        assertEquals(WidthClass.COMPACT,widthClass(320))
        assertEquals(WidthClass.COMPACT,widthClass(599))
        assertEquals(WidthClass.MEDIUM,widthClass(600))
        assertEquals(WidthClass.MEDIUM,widthClass(839))
        assertEquals(WidthClass.EXPANDED,widthClass(840))
        assertEquals(WidthClass.EXPANDED,widthClass(1280))
    }

    @Test fun interfaceCopyStaysPlain() {
        val banned = Regex("""(?i)\b(seamless|supercharge|unlock|elevate|modern|sleek|welcome|hello|greetings)\b|!""")
        val sources = File("src/main/java/org/queuewatch/parked")
        for (file in sources.listFiles().orEmpty().filter { it.extension=="kt" }) {
            for (literal in Regex("\"[^\"\\n]*\"").findAll(file.readText())) {
                assertFalse("Review text in " + file.name + " " + literal.value, banned.containsMatchIn(literal.value))
            }
        }
    }
}
