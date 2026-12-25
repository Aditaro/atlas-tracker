import java.util.Properties

plugins { id("com.android.application") }

// The permanent key lives outside the project. Losing it means nobody can update without losing their data.
val keys = Properties().apply {
    val file = File(System.getenv("ATLAS_ANDROID") ?: "${System.getProperty("user.home")}/atlas-android", "keys/keystore.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}

// One version for everything: "1.2.3" in package.json becomes 1.2.3 here, and 10203 for Android to compare.
val version = Regex("\"version\": \"(\\d+)\\.(\\d+)\\.(\\d+)(-[\\w.-]+)?\"").find(file("../../package.json").readText())!!.groupValues

android {
    namespace = "app.atlas"
    compileSdk = 37
    ndkVersion = "29.0.14206865"
    defaultConfig {
        applicationId = "app.atlas"
        minSdk = 34
        targetSdk = 37
        versionCode = version[1].toInt() * 10_000 + version[2].toInt() * 100 + version[3].toInt()
        versionName = "${version[1]}.${version[2]}.${version[3]}${version[4]}"
        ndk { abiFilters += "arm64-v8a" }
        externalNativeBuild { ndkBuild { arguments += "APP_STL=c++_shared" } }
    }
    signingConfigs {
        create("atlas") {
            if (keys.isNotEmpty()) {
                storeFile = file(keys.getProperty("storeFile"))
                storePassword = keys.getProperty("storePassword")
                keyAlias = keys.getProperty("keyAlias")
                keyPassword = keys.getProperty("keyPassword")
            }
        }
    }
    buildTypes {
        // Test builds install beside the real app with their own data, so they can never touch it.
        debug { applicationIdSuffix = ".test"; resValue("string", "app_name", "Atlas Test"); resValue("string", "releases", "http://127.0.0.1:43999/releases") }
        release {
            resValue("string", "app_name", "Atlas")
            resValue("string", "releases", "https://api.github.com/repos/Aditaro/atlas-tracker/releases?per_page=10")
            signingConfig = signingConfigs.getByName("atlas")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    buildFeatures { resValues = true }
    externalNativeBuild { ndkBuild { path = file("src/main/cpp/Android.mk") } }
    androidResources { noCompress += "zip" }
}

dependencies {
    implementation("androidx.webkit:webkit:1.18.0")
    implementation("androidx.core:core:1.17.0")
}
