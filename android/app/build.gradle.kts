plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    val releaseStorePath = System.getenv("ORDINAL_ANDROID_KEYSTORE_PATH")
    val releaseStorePassword = System.getenv("ORDINAL_ANDROID_KEYSTORE_PASSWORD")
    val releaseKeyAlias = System.getenv("ORDINAL_ANDROID_KEY_ALIAS")
    val releaseKeyPassword = System.getenv("ORDINAL_ANDROID_KEY_PASSWORD")

    if (!releaseStorePath.isNullOrBlank() && !releaseStorePassword.isNullOrBlank() &&
        !releaseKeyAlias.isNullOrBlank() && !releaseKeyPassword.isNullOrBlank()) {
        signingConfigs {
            create("ordinalRelease") {
                storeFile = file(releaseStorePath)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    namespace = "com.ordinal.browser"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.ordinal.browser"
        minSdk = 26
        targetSdk = 35
        versionCode = providers.gradleProperty("ordinalVersionCode").orNull?.toInt() ?: 3
        versionName = providers.gradleProperty("ordinalVersionName").orNull ?: "0.3.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (signingConfigs.findByName("ordinalRelease") != null) {
                signingConfig = signingConfigs.getByName("ordinalRelease")
            }
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.appcompat:appcompat:1.7.0")
}
