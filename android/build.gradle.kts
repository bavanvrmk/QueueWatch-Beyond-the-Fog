plugins {
    id("com.android.application") version "8.10.1"
    id("org.jetbrains.kotlin.android") version "2.1.21"
    id("org.jetbrains.kotlin.plugin.compose") version "2.1.21"
}
val reviewApi = providers.gradleProperty("reviewApi").orElse("").get()
require(reviewApi.isEmpty() || reviewApi.matches(Regex("[a-z0-9]{10}")))
android {
    namespace = "org.queuewatch.parked"
    compileSdk = 36
    buildToolsVersion = "36.0.0"
    defaultConfig {
        minSdk = 30
        targetSdk = 36
        versionCode = 4
        versionName = "0.4"
        buildConfigField("String", "REVIEW_API", "\"$reviewApi\"")
    }
    sourceSets["main"].assets.srcDir("../docs/offline")
    sourceSets["main"].assets.srcDir("../fixtures")
    androidResources { noCompress += "qwr" }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
dependencies {
    implementation("org.tensorflow:tensorflow-lite:2.17.0")
    implementation("androidx.camera:camera-camera2:1.4.2")
    implementation("androidx.camera:camera-lifecycle:1.4.2")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.compose.material3:material3:1.3.2")
    testImplementation("org.json:json:20250517")
    testImplementation("junit:junit:4.13.2")
}

tasks.withType<Test>().configureEach {
    if (providers.gradleProperty("labTest").isPresent) {
        systemProperty("labTest","true")
        outputs.upToDateWhen { false }
    }
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}
