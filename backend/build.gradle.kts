plugins {
    application
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.serialization)
    alias(libs.plugins.kover)
}

kotlin {
    jvmToolchain(21)
}

application {
    mainClass = "io.ktor.server.netty.EngineMain"
}

dependencies {
    implementation(libs.ktor.server.core)
    implementation(libs.ktor.server.netty)
    implementation(libs.ktor.server.config.yaml)
    implementation(libs.ktor.server.content.negotiation)
    implementation(libs.ktor.serialization.json)
    implementation(libs.exposed.core)
    implementation(libs.exposed.jdbc)
    implementation(libs.flyway.core)
    implementation(libs.flyway.postgresql)
    implementation(libs.hikari)
    implementation(libs.postgresql)
    implementation(libs.logback)
    implementation(libs.bcrypt)
    implementation(libs.ktor.client.core)
    implementation(libs.ktor.client.java)
    implementation(libs.ktor.client.content.negotiation)

    testImplementation(libs.kotlin.test)
    testImplementation(libs.ktor.server.test.host)
    testImplementation(libs.embedded.postgres)
    testImplementation(platform(libs.embedded.postgres.binaries))
}

tasks.test {
    useJUnitPlatform()
    // ./gradlew test -PupdateSnapshots rewrites the stored snapshots
    systemProperty("updateSnapshots", providers.gradleProperty("updateSnapshots").isPresent)
}

// Gives `./gradlew run` the same variables Docker Compose reads from the root .env file
tasks.named<JavaExec>("run") {
    val envFile = rootDir.resolve("../.env")
    if (envFile.exists()) {
        envFile.readLines()
            .map { it.trim() }
            .filter { it.isNotEmpty() && !it.startsWith("#") && "=" in it }
            .forEach { environment(it.substringBefore("="), it.substringAfter("=")) }
    }
}

// The API on an embedded PostgreSQL, for development without Docker
tasks.register<JavaExec>("runLocal") {
    group = "application"
    description = "Runs the API with an embedded PostgreSQL stored in .local-db"
    classpath = sourceSets.test.get().runtimeClasspath
    mainClass = "dev.pokegame.LocalServerKt"
    workingDir = projectDir
    // Only LOCAL_ADMINS is read from the root .env, so Brevo and the email key stay local
    val envFile = rootDir.resolve("../.env")
    if (envFile.exists()) {
        envFile.readLines()
            .map { it.trim() }
            .firstOrNull { it.startsWith("LOCAL_ADMINS=") }
            ?.let { environment("LOCAL_ADMINS", it.substringAfter("=")) }
    }
}

kover {
    reports {
        verify {
            rule {
                minBound(80)
            }
        }
    }
}
