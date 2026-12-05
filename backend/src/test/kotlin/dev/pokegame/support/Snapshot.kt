package dev.pokegame.support

import java.io.File
import kotlin.test.assertEquals
import kotlin.test.fail

private val snapshotDir = File("src/test/resources/snapshots")

/**
 * Compares [actual] with the stored snapshot. A missing snapshot is written locally and
 * fails on CI. Run `./gradlew test -PupdateSnapshots` to accept intentional changes.
 */
fun assertMatchesSnapshot(name: String, actual: String) {
    val file = snapshotDir.resolve("$name.snap")
    val update = System.getProperty("updateSnapshots").toBoolean()

    if (!update && !file.exists() && System.getenv("CI") != null) {
        fail("Missing snapshot: ${file.path}")
    }
    if (update || !file.exists()) {
        file.parentFile.mkdirs()
        file.writeText(actual + "\n")
    }
    assertEquals(file.readText().replace("\r\n", "\n").trimEnd(), actual.trimEnd())
}
