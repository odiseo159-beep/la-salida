import java.io.File
import java.io.FileInputStream
import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.compose.compiler)
}

// Firma de release. El keystore vive FUERA del repo y nunca se commitea.
// Se busca, en orden: la variable de entorno LA_SALIDA_KEYSTORE_PROPERTIES,
// o un keystore.properties en la raíz del proyecto.
// Si no hay ninguno (el caso de un juez que clona el repo), el release se firma
// con la llave de debug para que el APK siga siendo instalable.
val keystoreProps = Properties().apply {
    val fromEnv = System.getenv("LA_SALIDA_KEYSTORE_PROPERTIES")?.let { File(it) }
    val fromRoot = rootProject.file("keystore.properties")
    val source = when {
        fromEnv != null && fromEnv.exists() -> fromEnv
        fromRoot.exists() -> fromRoot
        else -> null
    }
    if (source != null) FileInputStream(source).use { load(it) }
}
val hasReleaseKeystore = keystoreProps.getProperty("storeFile") != null

android {
    namespace = "com.la_salida"
    compileSdk = 37

    defaultConfig {
        applicationId = "com.la_salida"
        minSdk = 26
        targetSdk = 37
        versionCode = 3
        versionName = "1.2"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        // A dónde apunta la app. 10.0.2.2 es el host visto desde el emulador.
        // Para un teléfono por USB o un proxy desplegado, pásalo al compilar:
        //   ./gradlew assembleRelease -PlaSalidaProxyUrl=https://mi-proxy.example
        val proxyUrl =
            (project.findProperty("laSalidaProxyUrl") as String?) ?: "http://10.0.2.2:8787"
        buildConfigField("String", "PROXY_URL", "\"$proxyUrl\"")
    }

    signingConfigs {
        if (hasReleaseKeystore) {
            create("release") {
                storeFile = file(keystoreProps.getProperty("storeFile"))
                storePassword = keystoreProps.getProperty("storePassword")
                keyAlias = keystoreProps.getProperty("keyAlias")
                keyPassword = keystoreProps.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = if (hasReleaseKeystore) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.multimult)
    implementation(libs.androidx.work.runtime)
    implementation(libs.seeker.connect)
    implementation(libs.seeker.connect.compose)
    testImplementation(libs.junit)
    androidTestImplementation(platform(libs.androidx.compose.bom))
    androidTestImplementation(libs.androidx.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(libs.androidx.junit)
    debugImplementation(libs.androidx.compose.ui.test.manifest)
    debugImplementation(libs.androidx.compose.ui.tooling)
}
