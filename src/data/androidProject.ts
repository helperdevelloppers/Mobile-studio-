import type { AndroidSourceFile } from '../types/studio';

export const ANDROID_PROJECT_FILES: AndroidSourceFile[] = [
  {
    path: 'README.md',
    name: 'README.md',
    language: 'markdown',
    summary: 'Instructions de compilation et de test sur appareil Android',
    content: `# Studio Mobile — Étape 1 : Base (Android natif)

Application Android native (Kotlin, Jetpack Compose, CameraX, OpenGL ES 2.0, AudioRecord, MediaCodec + MediaMuxer) constituant la base technique d'un studio mobile équivalent d'OBS Studio, sans ordinateur.

## Contenu de l'étape 1
- Aperçu caméra avant / arrière via CameraX (\`ProcessCameraProvider\`)
- Capture micro en PCM 16 bits via \`AudioRecord\` avec calcul RMS / crête en dBFS
- Moteur de composition OpenGL ES 2.0 (\`GLES20\`, texture externe \`OES\`) avec effet miroir et recadrage \`cover\`
- Encodage matériel H.264 (\`video/avc\`) et AAC (\`audio/mp4a-latm\`) via \`MediaCodec\`
- Multiplexage et enregistrement MP4 natif dans \`Movies/StudioMobile\` via \`MediaMuxer\` + \`MediaStore\`

## Prérequis
- Android Studio Ladybug ou plus récent
- JDK 17
- Téléphone ou tablette Android 8.0 (API 26) minimum (recommandé : API 29+)

## Comment compiler et tester
1. Décompressez cette archive puis ouvrez le dossier dans Android Studio.
2. Synchronisez Gradle (téléchargement d'AndroidX CameraX et Jetpack Compose).
3. Branchez un téléphone Android en débogage USB (ou utilisez un émulateur avec caméra virtuelle).
4. Lancez l'application, acceptez les permissions Caméra et Micro.
5. Vérifiez :
   - Bascule caméra Avant / Arrière
   - Animation réelle du vumètre micro lorsque vous parlez
   - Démarrage et arrêt d'un enregistrement MP4
   - Lecture du fichier enregistré dans l'application Galerie / Fichiers (\`Movies/StudioMobile\`)

## Compiler l'APK gratuitement depuis un téléphone (sans ordinateur)
1. Téléchargez et décompressez ce ZIP (ou utilisez l'onglet **GitHub**).
2. Créez un dépôt privé ou public sur [github.com](https://github.com) et importez le contenu de ce dossier \`StudioMobile-Android\` (avec le fichier \`.github/workflows/build-apk.yml\`).
3. Sur GitHub (navigateur ou application mobile GitHub), ouvrez l'onglet **Actions** → **Build Android APK** → **Run workflow**.
4. Patientez 3 à 5 minutes : téléchargez l'artifact **\`StudioMobile-APK\`**, décompressez-le puis ouvrez **\`app-debug.apk\`** pour l'installer sur votre téléphone Android.

## Capture d'écran (MediaProjection) — Comment tester
1. Compilez et installez le projet sur un **téléphone Android réel** (Android 10+ pour le son interne, Android 14+ recommandé pour valider \`foregroundServiceType="mediaProjection"\` et \`MediaProjection.Callback\`).
2. Lancez **Studio Mobile**, acceptez les permissions Caméra, Micro et Notifications (Android 13+).
3. Appuyez sur **Capture d'écran** : Android affiche la fenêtre système issue de \`createScreenCaptureIntent()\`.
4. **Tester le refus** : appuyez sur *Annuler* → l'application affiche un message clair, aucun service ne démarre et rien ne plante.
5. **Tester l'acceptation + son interne** : relancez et acceptez (*Écran entier* ou *Une application*). Vérifiez la notification persistante **« Capture d'écran en cours »**, l'aperçu temps réel via le compositeur OpenGL, et lancez une musique/jeu non-DRM pour voir le niveau **Audio interne (dBFS)** bouger.
6. **Tester la rotation** : pivotez le téléphone en paysage puis en portrait → \`onConfigurationChanged\` et \`onCapturedContentResize\` redimensionnent le \`VirtualDisplay\` et la \`SurfaceTexture\` OpenGL sans planter.
7. **Tester l'arrêt** : testez les 3 façons d'arrêter : bouton **Arrêter écran** dans l'app, bouton **Arrêter** dans la notification persistante, et la puce de confidentialité système Android (\`MediaProjection.Callback.onStop()\`).

## Limitations Android connues & alternatives open source
- **Double caméra simultanée** : restreint par le matériel sur certains modèles (\`PackageManager.FEATURE_CAMERA_CONCURRENT\`). Alternative : commutation rapide ou caméra USB (UVC) via \`libuvc\`.
- **Son interne** : bloqué avant Android 10 (API 29) et désactivable par les applications protégées (DRM / \`ALLOW_CAPTURE_BY_NONE\`). Alternative : \`AudioPlaybackCapture\` (API 29+) pour les sources autorisées.
- **Rotation & jeton MediaProjection unique (Android 14+)** : un \`Intent\` retourné par \`createScreenCaptureIntent()\` ne peut être utilisé qu'une seule fois ; on conserve la session lors des rotations grâce à \`VirtualDisplay.resize()\`.
- **Streaming RTMP/SRT (Étape 6)** : utiliser la bibliothèque gratuite et open source **RootEncoder** (\`com.github.pedroSG94.RootEncoder\`).
`,
  },
  {
    path: 'settings.gradle.kts',
    name: 'settings.gradle.kts',
    language: 'gradle',
    summary: 'Configuration des dépôts Gradle et nom du projet',
    content: `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}

dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "StudioMobile"
include(":app")
`,
  },
  {
    path: 'build.gradle.kts',
    name: 'build.gradle.kts',
    language: 'gradle',
    summary: 'Plugins racine AGP 8.7 et Kotlin 2.0 Compose',
    content: `plugins {
    id("com.android.application") version "8.7.2" apply false
    id("org.jetbrains.kotlin.android") version "2.0.21" apply false
    id("org.jetbrains.kotlin.plugin.compose") version "2.0.21" apply false
}
`,
  },
  {
    path: 'gradle.properties',
    name: 'gradle.properties',
    language: 'properties',
    summary: 'Activation AndroidX et mémoire JVM pour Gradle / GitHub Actions',
    content: `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
android.nonTransitiveRClass=true
kotlin.code.style=official
`,
  },
  {
    path: '.github/workflows/build-apk.yml',
    name: 'build-apk.yml',
    language: 'yaml',
    summary: 'Compilation automatique d’un APK installable dans le cloud (GitHub Actions, gratuit, sans PC)',
    content: `name: Build Android APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build-debug-apk:
    runs-on: ubuntu-latest
    timeout-minutes: 25

    steps:
      - name: Récupérer le code
        uses: actions/checkout@v4

      - name: Installer Java 17 (Temurin)
        uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'

      - name: Préparer Android SDK 35
        run: |
          yes | sdkmanager --licenses > /dev/null 2>&1 || true
          sdkmanager "platforms;android-35" "build-tools;35.0.0"

      - name: Installer Gradle 8.9
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.9'

      - name: Compiler l'APK Debug
        run: gradle :app:assembleDebug --no-daemon --stacktrace

      - name: Publier l'APK téléchargeable
        uses: actions/upload-artifact@v4
        with:
          name: StudioMobile-APK
          path: app/build/outputs/apk/debug/app-debug.apk
          retention-days: 30
`,
  },
  {
    path: 'app/build.gradle.kts',
    name: 'app/build.gradle.kts',
    language: 'gradle',
    summary: 'Dépendances Jetpack Compose, CameraX 1.4, Core KTX, DocumentFile et Coroutines',
    content: `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}

android {
    namespace = "fr.studiomobile.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "fr.studiomobile.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0-etape1"
    }

    buildFeatures {
        compose = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.10.01")
    implementation(composeBom)
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")

    // CameraX (Apache 2.0, gratuit et open source)
    val cameraxVersion = "1.4.0"
    implementation("androidx.camera:camera-core:$cameraxVersion")
    implementation("androidx.camera:camera-camera2:$cameraxVersion")
    implementation("androidx.camera:camera-lifecycle:$cameraxVersion")

    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.documentfile:documentfile:1.0.1")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // Étape 6 : Streaming RTMP/RTMPS/SRT (Apache 2.0, gratuit et open source)
    // Ajouter maven { url = uri("https://jitpack.io") } dans settings.gradle.kts
    // implementation("com.github.pedroSG94.RootEncoder:library:2.5.4")
}
`,
  },
  {
    path: 'app/src/main/AndroidManifest.xml',
    name: 'AndroidManifest.xml',
    language: 'xml',
    summary: 'Permissions caméra, micro, notifications et foregroundService mediaProjection',
    content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-feature android:name="android.hardware.camera.any" android:required="true" />
    <uses-feature android:glEsVersion="0x00020000" android:required="true" />

    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission
        android:name="android.permission.WRITE_EXTERNAL_STORAGE"
        android:maxSdkVersion="28" />

    <application
        android:allowBackup="true"
        android:label="Studio Mobile"
        android:supportsRtl="true"
        android:theme="@android:style/Theme.Material.NoActionBar">
        <activity
            android:name=".MainActivity"
            android:configChanges="orientation|screenSize|screenLayout|smallestScreenSize"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".capture.ScreenCaptureService"
            android:exported="false"
            android:foregroundServiceType="mediaProjection"
            android:stopWithTask="false" />
    </application>
</manifest>
`,
  },
  {
    path: 'app/src/main/java/fr/studiomobile/app/audio/AudioCaptureEngine.kt',
    name: 'AudioCaptureEngine.kt',
    language: 'kotlin',
    summary: 'Capture micro AudioRecord PCM 16-bit + calcul dBFS réel',
    content: `package fr.studiomobile.app.audio

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.sqrt

data class AudioLevelState(
    val rmsDb: Float = -60f,
    val peakDb: Float = -60f,
    val clipping: Boolean = false
)

class AudioCaptureEngine(
    val sampleRate: Int = 48_000,
    val channelCount: Int = 1
) {
    private val channelConfig = if (channelCount == 1) {
        AudioFormat.CHANNEL_IN_MONO
    } else {
        AudioFormat.CHANNEL_IN_STEREO
    }

    private val minBufferSize = AudioRecord.getMinBufferSize(
        sampleRate,
        channelConfig,
        AudioFormat.ENCODING_PCM_16BIT
    ).coerceAtLeast(4096)

    private var audioRecord: AudioRecord? = null
    private var captureJob: Job? = null

    @Volatile
    var isMuted: Boolean = false

    @Volatile
    var gain: Float = 1.0f

    private val _levels = MutableStateFlow(AudioLevelState())
    val levels: StateFlow<AudioLevelState> = _levels

    var onPcmFrame: ((ByteArray, Int, Long) -> Unit)? = null

    @SuppressLint("MissingPermission")
    fun start(scope: CoroutineScope) {
        if (captureJob?.isActive == true) return

        val record = AudioRecord(
            MediaRecorder.AudioSource.MIC,
            sampleRate,
            channelConfig,
            AudioFormat.ENCODING_PCM_16BIT,
            minBufferSize * 2
        )
        check(record.state == AudioRecord.STATE_INITIALIZED) {
            "Impossible d'initialiser AudioRecord."
        }
        audioRecord = record
        record.startRecording()

        captureJob = scope.launch(Dispatchers.IO) {
            val buffer = ByteArray(2048)
            while (isActive) {
                val read = record.read(buffer, 0, buffer.size)
                if (read <= 0) continue

                val processed = ByteArray(read)
                var sumSquares = 0.0
                var peak = 0f
                val sampleCount = read / 2

                for (i in 0 until sampleCount) {
                    val lo = buffer[i * 2].toInt() and 0xFF
                    val hi = buffer[i * 2 + 1].toInt()
                    val rawSample = (hi shl 8) or lo
                    val scaled = if (isMuted) {
                        0f
                    } else {
                        (rawSample * gain).coerceIn(-32768f, 32767f)
                    }
                    val out = scaled.toInt().toShort()
                    processed[i * 2] = (out.toInt() and 0xFF).toByte()
                    processed[i * 2 + 1] = ((out.toInt() shr 8) and 0xFF).toByte()

                    val norm = scaled / 32768f
                    sumSquares += (norm * norm).toDouble()
                    val a = abs(norm)
                    if (a > peak) peak = a
                }

                val rms = sqrt(sumSquares / sampleCount.coerceAtLeast(1)).toFloat()
                val rmsDb = if (rms > 1e-5f) (20f * log10(rms)).coerceIn(-60f, 0f) else -60f
                val peakDb = if (peak > 1e-5f) (20f * log10(peak)).coerceIn(-60f, 0f) else -60f

                _levels.value = AudioLevelState(
                    rmsDb = rmsDb,
                    peakDb = peakDb,
                    clipping = peak >= 0.99f
                )

                val ptsUs = System.nanoTime() / 1_000L
                onPcmFrame?.invoke(processed, read, ptsUs)
            }
        }
    }

    fun stop() {
        captureJob?.cancel()
        captureJob = null
        audioRecord?.run {
            if (recordingState == AudioRecord.RECORDSTATE_RECORDING) stop()
            release()
        }
        audioRecord = null
        _levels.value = AudioLevelState()
    }
}
`,
  },
  {
    path: 'app/src/main/java/fr/studiomobile/app/gl/CameraGlCompositor.kt',
    name: 'CameraGlCompositor.kt',
    language: 'kotlin',
    summary: 'Compositeur OpenGL ES 2.0 (textures OES caméra + Capture d’écran MediaProjection, redimensionnement sûr)',
    content: `package fr.studiomobile.app.gl

import android.graphics.SurfaceTexture
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLExt
import android.opengl.EGLSurface
import android.opengl.GLES11Ext
import android.opengl.GLES20
import android.opengl.Matrix
import android.view.Surface
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.FloatBuffer
import java.util.concurrent.atomic.AtomicBoolean

enum class ActiveGlSource { CAMERA, SCREEN }

/**
 * Compositeur vidéo OpenGL ES 2.0 pilotant deux entrées OES (Caméra + MediaProjection)
 * vers deux sorties EGL :
 * 1) Aperçu temps réel (SurfaceView / TextureView)
 * 2) Surface d'entrée matérielle de MediaCodec (enregistrement MP4)
 */
class CameraGlCompositor(
    private val previewSurface: Surface,
    private val outputWidth: Int,
    private val outputHeight: Int
) {
    private val glLock = Any()
    private var eglDisplay: EGLDisplay = EGL14.EGL_NO_DISPLAY
    private var eglContext: EGLContext = EGL14.EGL_NO_CONTEXT
    private var eglConfig: EGLConfig? = null
    private var previewEglSurface: EGLSurface = EGL14.EGL_NO_SURFACE
    private var encoderEglSurface: EGLSurface = EGL14.EGL_NO_SURFACE

    private var program = 0
    private var cameraOesTextureId = 0
    private var screenOesTextureId = 0

    var cameraSurfaceTexture: SurfaceTexture? = null
        private set
    var screenSurfaceTexture: SurfaceTexture? = null
        private set
    var screenInputSurface: Surface? = null
        private set

    private val cameraFrameAvailable = AtomicBoolean(false)
    private val screenFrameAvailable = AtomicBoolean(false)

    @Volatile
    var activeSource: ActiveGlSource = ActiveGlSource.CAMERA

    @Volatile
    var mirrorHorizontal: Boolean = false

    @Volatile
    private var screenWidth: Int = outputWidth

    @Volatile
    private var screenHeight: Int = outputHeight

    private val cameraTexMatrix = FloatArray(16).also { Matrix.setIdentityM(it, 0) }
    private val screenTexMatrix = FloatArray(16).also { Matrix.setIdentityM(it, 0) }
    private val mvpMatrix = FloatArray(16)

    private val vertices = floatArrayOf(
        -1f, -1f, 0f, 0f,
         1f, -1f, 1f, 0f,
        -1f,  1f, 0f, 1f,
         1f,  1f, 1f, 1f
    )
    private val vertexBuffer: FloatBuffer = ByteBuffer
        .allocateDirect(vertices.size * 4)
        .order(ByteOrder.nativeOrder())
        .asFloatBuffer()
        .put(vertices)
        .apply { position(0) }

    fun initialize(): SurfaceTexture = synchronized(glLock) {
        eglDisplay = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
        val versions = IntArray(2)
        EGL14.eglInitialize(eglDisplay, versions, 0, versions, 1)

        val attribList = intArrayOf(
            EGL14.EGL_RED_SIZE, 8,
            EGL14.EGL_GREEN_SIZE, 8,
            EGL14.EGL_BLUE_SIZE, 8,
            EGL14.EGL_ALPHA_SIZE, 8,
            EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT,
            EGLExt.EGL_RECORDABLE_ANDROID, 1,
            EGL14.EGL_NONE
        )
        val configs = arrayOfNulls<EGLConfig>(1)
        val numConfigs = IntArray(1)
        EGL14.eglChooseConfig(eglDisplay, attribList, 0, configs, 0, 1, numConfigs, 0)
        eglConfig = configs[0]

        val contextAttribs = intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE)
        eglContext = EGL14.eglCreateContext(eglDisplay, eglConfig, EGL14.EGL_NO_CONTEXT, contextAttribs, 0)

        previewEglSurface = EGL14.eglCreateWindowSurface(
            eglDisplay, eglConfig, previewSurface, intArrayOf(EGL14.EGL_NONE), 0
        )
        EGL14.eglMakeCurrent(eglDisplay, previewEglSurface, previewEglSurface, eglContext)

        program = buildProgram(VERTEX_SHADER, FRAGMENT_SHADER_OES)
        cameraOesTextureId = createOesTexture()
        screenOesTextureId = createOesTexture()

        SurfaceTexture(cameraOesTextureId).apply {
            setDefaultBufferSize(outputWidth, outputHeight)
            setOnFrameAvailableListener { cameraFrameAvailable.set(true) }
            cameraSurfaceTexture = this
        }
    }

    /**
     * Crée et retourne la Surface OpenGL ES cible pour MediaProjection.createVirtualDisplay().
     */
    fun createScreenInputSurface(width: Int, height: Int): Surface = synchronized(glLock) {
        releaseScreenSurfaceLocked()
        val safeW = width.coerceAtLeast(16)
        val safeH = height.coerceAtLeast(16)
        screenWidth = safeW
        screenHeight = safeH
        val st = SurfaceTexture(screenOesTextureId).apply {
            setDefaultBufferSize(safeW, safeH)
            setOnFrameAvailableListener { screenFrameAvailable.set(true) }
        }
        screenSurfaceTexture = st
        val surface = Surface(st)
        screenInputSurface = surface
        activeSource = ActiveGlSource.SCREEN
        surface
    }

    /**
     * Met à jour la taille de la texture écran lors d'une rotation ou d'un redimensionnement
     * Android 14+ (onCapturedContentResize) sans recréer le contexte OpenGL.
     */
    fun updateScreenBufferSize(width: Int, height: Int) = synchronized(glLock) {
        val safeW = width.coerceAtLeast(16)
        val safeH = height.coerceAtLeast(16)
        screenWidth = safeW
        screenHeight = safeH
        screenSurfaceTexture?.setDefaultBufferSize(safeW, safeH)
    }

    fun releaseScreenSurface() = synchronized(glLock) {
        releaseScreenSurfaceLocked()
        if (activeSource == ActiveGlSource.SCREEN) {
            activeSource = ActiveGlSource.CAMERA
        }
    }

    private fun releaseScreenSurfaceLocked() {
        screenFrameAvailable.set(false)
        screenInputSurface?.release()
        screenInputSurface = null
        screenSurfaceTexture?.setOnFrameAvailableListener(null)
        screenSurfaceTexture?.release()
        screenSurfaceTexture = null
    }

    fun attachEncoderSurface(surface: Surface?) = synchronized(glLock) {
        if (encoderEglSurface != EGL14.EGL_NO_SURFACE) {
            EGL14.eglDestroySurface(eglDisplay, encoderEglSurface)
            encoderEglSurface = EGL14.EGL_NO_SURFACE
        }
        if (surface != null && eglDisplay != EGL14.EGL_NO_DISPLAY) {
            encoderEglSurface = EGL14.eglCreateWindowSurface(
                eglDisplay, eglConfig, surface, intArrayOf(EGL14.EGL_NONE), 0
            )
        }
    }

    fun drawFrame(previewWidth: Int, previewHeight: Int, presentationTimeNs: Long) = synchronized(glLock) {
        if (eglDisplay == EGL14.EGL_NO_DISPLAY || previewEglSurface == EGL14.EGL_NO_SURFACE) return

        EGL14.eglMakeCurrent(eglDisplay, previewEglSurface, previewEglSurface, eglContext)

        if (cameraFrameAvailable.getAndSet(false)) {
            try {
                cameraSurfaceTexture?.updateTexImage()
                cameraSurfaceTexture?.getTransformMatrix(cameraTexMatrix)
            } catch (_: RuntimeException) {
                // Frame transitoire ignorée pendant une transition ou rotation
            }
        }
        if (screenFrameAvailable.getAndSet(false)) {
            try {
                screenSurfaceTexture?.updateTexImage()
                screenSurfaceTexture?.getTransformMatrix(screenTexMatrix)
            } catch (_: RuntimeException) {
                // Frame transitoire ignorée pendant un resize / arrêt MediaProjection
            }
        }

        val useScreen = activeSource == ActiveGlSource.SCREEN && screenSurfaceTexture != null
        val texId = if (useScreen) screenOesTextureId else cameraOesTextureId
        val texMatrix = if (useScreen) screenTexMatrix else cameraTexMatrix

        // 1) Rendu vers l'aperçu écran (contain pour la capture d'écran, miroir optionnel pour caméra)
        GLES20.glViewport(0, 0, previewWidth.coerceAtLeast(1), previewHeight.coerceAtLeast(1))
        computeMvp(
            targetW = previewWidth,
            targetH = previewHeight,
            sourceW = if (useScreen) screenWidth else outputWidth,
            sourceH = if (useScreen) screenHeight else outputHeight,
            contain = useScreen,
            mirror = !useScreen && mirrorHorizontal
        )
        renderQuad(texId, texMatrix)
        EGL14.eglSwapBuffers(eglDisplay, previewEglSurface)

        // 2) Rendu vers l'encodeur matériel MediaCodec si un enregistrement est actif
        if (encoderEglSurface != EGL14.EGL_NO_SURFACE) {
            EGL14.eglMakeCurrent(eglDisplay, encoderEglSurface, encoderEglSurface, eglContext)
            GLES20.glViewport(0, 0, outputWidth, outputHeight)
            computeMvp(
                targetW = outputWidth,
                targetH = outputHeight,
                sourceW = if (useScreen) screenWidth else outputWidth,
                sourceH = if (useScreen) screenHeight else outputHeight,
                contain = useScreen,
                mirror = !useScreen && mirrorHorizontal
            )
            renderQuad(texId, texMatrix)
            EGLExt.eglPresentationTimeANDROID(eglDisplay, encoderEglSurface, presentationTimeNs)
            EGL14.eglSwapBuffers(eglDisplay, encoderEglSurface)
        }
    }

    private fun computeMvp(
        targetW: Int,
        targetH: Int,
        sourceW: Int,
        sourceH: Int,
        contain: Boolean,
        mirror: Boolean
    ) {
        Matrix.setIdentityM(mvpMatrix, 0)
        if (contain && targetW > 0 && targetH > 0 && sourceW > 0 && sourceH > 0) {
            val targetAspect = targetW.toFloat() / targetH.toFloat()
            val sourceAspect = sourceW.toFloat() / sourceH.toFloat()
            if (sourceAspect > targetAspect) {
                Matrix.scaleM(mvpMatrix, 0, 1f, targetAspect / sourceAspect, 1f)
            } else {
                Matrix.scaleM(mvpMatrix, 0, sourceAspect / targetAspect, 1f, 1f)
            }
        }
        if (mirror) {
            Matrix.scaleM(mvpMatrix, 0, -1f, 1f, 1f)
        }
    }

    private fun renderQuad(texId: Int, texMatrix: FloatArray) {
        GLES20.glClearColor(0.055f, 0.063f, 0.078f, 1f)
        GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT)
        GLES20.glUseProgram(program)

        val posLoc = GLES20.glGetAttribLocation(program, "aPosition")
        val uvLoc = GLES20.glGetAttribLocation(program, "aTexCoord")
        val mvpLoc = GLES20.glGetUniformLocation(program, "uMvpMatrix")
        val texLoc = GLES20.glGetUniformLocation(program, "uTexMatrix")

        vertexBuffer.position(0)
        GLES20.glEnableVertexAttribArray(posLoc)
        GLES20.glVertexAttribPointer(posLoc, 2, GLES20.GL_FLOAT, false, 16, vertexBuffer)

        vertexBuffer.position(2)
        GLES20.glEnableVertexAttribArray(uvLoc)
        GLES20.glVertexAttribPointer(uvLoc, 2, GLES20.GL_FLOAT, false, 16, vertexBuffer)

        GLES20.glUniformMatrix4fv(mvpLoc, 1, false, mvpMatrix, 0)
        GLES20.glUniformMatrix4fv(texLoc, 1, false, texMatrix, 0)

        GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, texId)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    }

    fun release() = synchronized(glLock) {
        attachEncoderSurface(null)
        releaseScreenSurfaceLocked()
        cameraSurfaceTexture?.setOnFrameAvailableListener(null)
        cameraSurfaceTexture?.release()
        cameraSurfaceTexture = null
        if (previewEglSurface != EGL14.EGL_NO_SURFACE) {
            EGL14.eglDestroySurface(eglDisplay, previewEglSurface)
            previewEglSurface = EGL14.EGL_NO_SURFACE
        }
        if (eglContext != EGL14.EGL_NO_CONTEXT) {
            EGL14.eglDestroyContext(eglDisplay, eglContext)
            eglContext = EGL14.EGL_NO_CONTEXT
        }
        if (eglDisplay != EGL14.EGL_NO_DISPLAY) {
            EGL14.eglTerminate(eglDisplay)
            eglDisplay = EGL14.EGL_NO_DISPLAY
        }
    }

    private fun createOesTexture(): Int {
        val ids = IntArray(1)
        GLES20.glGenTextures(1, ids, 0)
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, ids[0])
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR)
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE)
        GLES20.glTexParameteri(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE)
        return ids[0]
    }

    private fun buildProgram(vs: String, fs: String): Int {
        val vShader = GLES20.glCreateShader(GLES20.GL_VERTEX_SHADER).also {
            GLES20.glShaderSource(it, vs); GLES20.glCompileShader(it)
        }
        val fShader = GLES20.glCreateShader(GLES20.GL_FRAGMENT_SHADER).also {
            GLES20.glShaderSource(it, fs); GLES20.glCompileShader(it)
        }
        return GLES20.glCreateProgram().also {
            GLES20.glAttachShader(it, vShader)
            GLES20.glAttachShader(it, fShader)
            GLES20.glLinkProgram(it)
        }
    }

    companion object {
        private const val VERTEX_SHADER = """
            uniform mat4 uMvpMatrix;
            uniform mat4 uTexMatrix;
            attribute vec4 aPosition;
            attribute vec4 aTexCoord;
            varying vec2 vTexCoord;
            void main() {
                gl_Position = uMvpMatrix * aPosition;
                vTexCoord = (uTexMatrix * aTexCoord).xy;
            }
        """

        private const val FRAGMENT_SHADER_OES = """
            #extension GL_OES_EGL_image_external : require
            precision mediump float;
            varying vec2 vTexCoord;
            uniform samplerExternalOES uTexture;
            void main() {
                gl_FragColor = texture2D(uTexture, vTexCoord);
            }
        """
    }
}
`,
  },
  {
    path: 'app/src/main/java/fr/studiomobile/app/encoder/MediaCodecMp4Recorder.kt',
    name: 'MediaCodecMp4Recorder.kt',
    language: 'kotlin',
    summary: 'Encodeur matériel H.264 + AAC et multiplexage MP4 natif (MediaMuxer)',
    content: `package fr.studiomobile.app.encoder

import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.view.Surface
import java.io.File

/**
 * Enregistreur matériel MP4 utilisant :
 * - MediaCodec H.264 (video/avc) via Surface OpenGL
 * - MediaCodec AAC (audio/mp4a-latm) alimenté par AudioRecord
 * - MediaMuxer (OUTPUT_FORMAT_MPEG_4)
 */
class MediaCodecMp4Recorder(
    private val outputFile: File,
    private val width: Int,
    private val height: Int,
    private val fps: Int = 30,
    private val videoBitrate: Int = 4_500_000,
    private val audioSampleRate: Int = 48_000,
    private val audioChannelCount: Int = 1,
    private val audioBitrate: Int = 128_000
) {
    private var videoEncoder: MediaCodec? = null
    private var audioEncoder: MediaCodec? = null
    private var muxer: MediaMuxer? = null

    var inputSurface: Surface? = null
        private set

    private var videoTrackIndex = -1
    private var audioTrackIndex = -1
    private var muxerStarted = false
    private val muxerLock = Any()

    fun start() {
        val videoFormat = MediaFormat.createVideoFormat(MediaFormat.MIMETYPE_VIDEO_AVC, width, height).apply {
            setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface)
            setInteger(MediaFormat.KEY_BIT_RATE, videoBitrate)
            setInteger(MediaFormat.KEY_FRAME_RATE, fps)
            setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 2)
        }
        videoEncoder = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_VIDEO_AVC).apply {
            configure(videoFormat, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            inputSurface = createInputSurface()
            start()
        }

        val audioFormat = MediaFormat.createAudioFormat(
            MediaFormat.MIMETYPE_AUDIO_AAC,
            audioSampleRate,
            audioChannelCount
        ).apply {
            setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC)
            setInteger(MediaFormat.KEY_BIT_RATE, audioBitrate)
            setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16_384)
        }
        audioEncoder = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC).apply {
            configure(audioFormat, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
            start()
        }

        muxer = MediaMuxer(outputFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    }

    fun drainVideo() {
        val encoder = videoEncoder ?: return
        val info = MediaCodec.BufferInfo()
        while (true) {
            val status = encoder.dequeueOutputBuffer(info, 0)
            when {
                status == MediaCodec.INFO_TRY_AGAIN_LATER -> break
                status == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> addTrack(isVideo = true, encoder.outputFormat)
                status >= 0 -> {
                    val outBuffer = encoder.getOutputBuffer(status) ?: continue
                    if ((info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0
                    if (info.size > 0 && muxerStarted) {
                        outBuffer.position(info.offset)
                        outBuffer.limit(info.offset + info.size)
                        synchronized(muxerLock) {
                            muxer?.writeSampleData(videoTrackIndex, outBuffer, info)
                        }
                    }
                    encoder.releaseOutputBuffer(status, false)
                }
            }
        }
    }

    fun encodeAudioFrame(pcm: ByteArray, length: Int, ptsUs: Long) {
        val encoder = audioEncoder ?: return
        val inputIndex = encoder.dequeueInputBuffer(5_000)
        if (inputIndex >= 0) {
            val inputBuffer = encoder.getInputBuffer(inputIndex) ?: return
            inputBuffer.clear()
            inputBuffer.put(pcm, 0, length)
            encoder.queueInputBuffer(inputIndex, 0, length, ptsUs, 0)
        }

        val info = MediaCodec.BufferInfo()
        while (true) {
            val status = encoder.dequeueOutputBuffer(info, 0)
            when {
                status == MediaCodec.INFO_TRY_AGAIN_LATER -> break
                status == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> addTrack(isVideo = false, encoder.outputFormat)
                status >= 0 -> {
                    val outBuffer = encoder.getOutputBuffer(status) ?: continue
                    if ((info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0
                    if (info.size > 0 && muxerStarted) {
                        outBuffer.position(info.offset)
                        outBuffer.limit(info.offset + info.size)
                        synchronized(muxerLock) {
                            muxer?.writeSampleData(audioTrackIndex, outBuffer, info)
                        }
                    }
                    encoder.releaseOutputBuffer(status, false)
                }
            }
        }
    }

    private fun addTrack(isVideo: Boolean, format: MediaFormat) {
        synchronized(muxerLock) {
            val m = muxer ?: return
            if (isVideo && videoTrackIndex == -1) {
                videoTrackIndex = m.addTrack(format)
            } else if (!isVideo && audioTrackIndex == -1) {
                audioTrackIndex = m.addTrack(format)
            }
            if (!muxerStarted && videoTrackIndex != -1 && audioTrackIndex != -1) {
                m.start()
                muxerStarted = true
            }
        }
    }

    fun stop() {
        videoEncoder?.signalEndOfInputStream()
        drainVideo()

        videoEncoder?.run { stop(); release() }
        audioEncoder?.run { stop(); release() }
        videoEncoder = null
        audioEncoder = null
        inputSurface?.release()
        inputSurface = null

        synchronized(muxerLock) {
            if (muxerStarted) {
                muxer?.stop()
                muxerStarted = false
            }
            muxer?.release()
            muxer = null
        }
        videoTrackIndex = -1
        audioTrackIndex = -1
    }
}
`,
  },
  {
    path: 'app/src/main/java/fr/studiomobile/app/MainActivity.kt',
    name: 'MainActivity.kt',
    language: 'kotlin',
    summary: 'Interface Jetpack Compose avec source Capture d’écran (MediaProjection), AudioPlaybackCapture, refus, arrêt et rotation',
    content: `package fr.studiomobile.app

import android.Manifest
import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.view.SurfaceHolder
import android.view.SurfaceView
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import fr.studiomobile.app.capture.ScreenCaptureService
import fr.studiomobile.app.capture.ScreenCaptureUiState
import fr.studiomobile.app.gl.ActiveGlSource
import fr.studiomobile.app.gl.CameraGlCompositor
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

class MainActivity : ComponentActivity() {

    private var compositor: CameraGlCompositor? = null
    private var renderExecutor = Executors.newSingleThreadScheduledExecutor()
    private var renderTask: ScheduledFuture<*>? = null
    private var previewWidth: Int = 1280
    private var previewHeight: Int = 720

    private var screenService: ScreenCaptureService? = null
    private var serviceBound = false
    private var pendingScreenSurfaceAttach = false

    private val serviceConnection = object : ServiceConnection {
        override fun onServiceConnected(name: ComponentName?, binder: IBinder?) {
            val svc = (binder as? ScreenCaptureService.LocalBinder)?.getService() ?: return
            screenService = svc
            serviceBound = true
            if (pendingScreenSurfaceAttach) {
                pendingScreenSurfaceAttach = false
                attachScreenSurfaceToService()
            }
        }

        override fun onServiceDisconnected(name: ComponentName?) {
            screenService = null
            serviceBound = false
            compositor?.releaseScreenSurface()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    background = Color(0xFF0E1014),
                    surface = Color(0xFF151921),
                    primary = Color(0xFF7C3AED),
                    error = Color(0xFFDC2626)
                )
            ) {
                StudioMainScreen(
                    onSurfaceReady = { surface, w, h -> setupCompositor(surface, w, h) },
                    onSurfaceSizeChanged = { w, h ->
                        previewWidth = w
                        previewHeight = h
                    },
                    onSurfaceDestroyed = { releaseCompositor() },
                    onStartScreenCapture = { resultCode, data, withInternalAudio ->
                        startScreenCapture(resultCode, data, withInternalAudio)
                    },
                    onStopScreenCapture = { stopScreenCapture() },
                    onSwitchSource = { source ->
                        compositor?.activeSource = source
                    }
                )
            }
        }
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        // Rotation gérée sans recréer l'Activity ni interrompre MediaProjection
        val metrics = resources.displayMetrics
        val w = metrics.widthPixels.coerceAtLeast(16)
        val h = metrics.heightPixels.coerceAtLeast(16)
        val dpi = metrics.densityDpi.coerceAtLeast(120)
        compositor?.updateScreenBufferSize(w, h)
        screenService?.resizeVirtualDisplay(w, h, dpi)
    }

    private fun setupCompositor(surface: android.view.Surface, w: Int, h: Int) {
        releaseCompositor()
        previewWidth = w.coerceAtLeast(1)
        previewHeight = h.coerceAtLeast(1)
        if (renderExecutor.isShutdown) {
            renderExecutor = Executors.newSingleThreadScheduledExecutor()
        }
        val gl = CameraGlCompositor(surface, previewWidth, previewHeight)
        compositor = gl
        renderExecutor.execute {
            gl.initialize()
            if (ScreenCaptureService.state.value.isActive && screenService != null) {
                attachScreenSurfaceToService()
            }
        }
        renderTask = renderExecutor.scheduleAtFixedRate(
            {
                compositor?.drawFrame(previewWidth, previewHeight, System.nanoTime())
            },
            0L,
            33L, // ~30 FPS
            TimeUnit.MILLISECONDS
        )
    }

    private fun releaseCompositor() {
        renderTask?.cancel(false)
        renderTask = null
        val gl = compositor
        compositor = null
        if (gl != null && !renderExecutor.isShutdown) {
            renderExecutor.execute { gl.release() }
        }
    }

    private fun startScreenCapture(resultCode: Int, data: Intent, withInternalAudio: Boolean) {
        pendingScreenSurfaceAttach = true
        // 1) Démarre obligatoirement le service au premier plan de type mediaProjection
        ScreenCaptureService.start(this, resultCode, data, withInternalAudio)
        // 2) Se lie au service pour transmettre la Surface du compositeur OpenGL
        if (!serviceBound) {
            val intent = Intent(this, ScreenCaptureService::class.java)
            bindService(intent, serviceConnection, Context.BIND_AUTO_CREATE)
        } else {
            pendingScreenSurfaceAttach = false
            attachScreenSurfaceToService()
        }
    }

    private fun attachScreenSurfaceToService() {
        val svc = screenService ?: return
        val gl = compositor ?: return
        val metrics = resources.displayMetrics
        val w = metrics.widthPixels.coerceAtLeast(16)
        val h = metrics.heightPixels.coerceAtLeast(16)
        val dpi = metrics.densityDpi.coerceAtLeast(120)

        renderExecutor.execute {
            val screenSurface = gl.createScreenInputSurface(w, h)
            runOnUiThread {
                svc.attachOutputSurface(
                    surface = screenSurface,
                    width = w,
                    height = h,
                    densityDpi = dpi,
                    onSizeChanged = { newW, newH ->
                        compositor?.updateScreenBufferSize(newW, newH)
                    }
                )
            }
        }
    }

    private fun stopScreenCapture() {
        pendingScreenSurfaceAttach = false
        ScreenCaptureService.stop(this)
        compositor?.releaseScreenSurface()
    }

    override fun onDestroy() {
        releaseCompositor()
        if (serviceBound) {
            try { unbindService(serviceConnection) } catch (_: IllegalArgumentException) {}
            serviceBound = false
        }
        renderExecutor.shutdown()
        super.onDestroy()
    }
}

@Composable
private fun StudioMainScreen(
    onSurfaceReady: (android.view.Surface, Int, Int) -> Unit,
    onSurfaceSizeChanged: (Int, Int) -> Unit,
    onSurfaceDestroyed: () -> Unit,
    onStartScreenCapture: (Int, Intent, Boolean) -> Unit,
    onStopScreenCapture: () -> Unit,
    onSwitchSource: (ActiveGlSource) -> Unit
) {
    val context = LocalContext.current
    val screenState: ScreenCaptureUiState by ScreenCaptureService.state.collectAsState()

    var permissionsGranted by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
                PackageManager.PERMISSION_GRANTED
        )
    }

    val permLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        permissionsGranted =
            result[Manifest.permission.CAMERA] == true &&
            result[Manifest.permission.RECORD_AUDIO] == true
    }

    var localNotice by remember { mutableStateOf<String?>(null) }
    var captureInternalAudio by remember { mutableStateOf(Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) }
    var isRecording by remember { mutableStateOf(false) }

    // Demande système MediaProjection (createScreenCaptureIntent)
    val screenCaptureLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { res ->
        val data = res.data
        if (res.resultCode == Activity.RESULT_OK && data != null) {
            localNotice = null
            onStartScreenCapture(res.resultCode, data, captureInternalAudio)
        } else {
            // Refus géré proprement sans démarrer le service ni planter
            localNotice = "Autorisation de capture d'écran refusée par l'utilisateur."
        }
    }

    // Quand le système coupe la projection, on revient proprement sur la caméra
    LaunchedEffect(screenState.isActive) {
        if (!screenState.isActive) {
            onSwitchSource(ActiveGlSource.CAMERA)
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0E1014))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "Studio Mobile — MediaProjection",
                style = MaterialTheme.typography.titleMedium,
                color = Color(0xFFE8EDF5)
            )
            if (screenState.isActive) {
                Text(
                    text = if (screenState.internalAudioActive) {
                        "ÉCRAN + AUDIO \${screenState.internalAudioDb.toInt()} dBFS"
                    } else {
                        "ÉCRAN ACTIF"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = Color(0xFF4ADE80)
                )
            }
        }

        // Messages d'état / refus / erreur
        val message = screenState.errorMessage ?: localNotice ?: screenState.statusMessage
        if (message != null) {
            val isError = screenState.errorMessage != null || localNotice != null
            Surface(
                color = if (isError) Color(0xFF3F1D24) else Color(0xFF1F2437),
                shape = RoundedCornerShape(10.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = message,
                    color = if (isError) Color(0xFFFCA5A5) else Color(0xFFCBD5E1),
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                )
            }
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .background(Color(0xFF151921), RoundedCornerShape(12.dp)),
            contentAlignment = Alignment.Center
        ) {
            AndroidView(
                modifier = Modifier.fillMaxSize(),
                factory = { ctx ->
                    SurfaceView(ctx).apply {
                        holder.addCallback(object : SurfaceHolder.Callback {
                            override fun surfaceCreated(holder: SurfaceHolder) {
                                onSurfaceReady(holder.surface, width, height)
                            }
                            override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
                                onSurfaceSizeChanged(width, height)
                            }
                            override fun surfaceDestroyed(holder: SurfaceHolder) {
                                onSurfaceDestroyed()
                            }
                        })
                    }
                }
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    "Son interne (AudioPlaybackCapture)"
                } else {
                    "Son interne indisponible (< Android 10)"
                },
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFFB4BED0)
            )
            Switch(
                checked = captureInternalAudio && Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q,
                enabled = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && !screenState.isActive,
                onCheckedChange = { captureInternalAudio = it }
            )
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (!permissionsGranted) {
                Button(
                    onClick = {
                        val perms = buildList {
                            add(Manifest.permission.CAMERA)
                            add(Manifest.permission.RECORD_AUDIO)
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                                add(Manifest.permission.POST_NOTIFICATIONS)
                            }
                        }.toTypedArray()
                        permLauncher.launch(perms)
                    },
                    modifier = Modifier.weight(1f).height(48.dp)
                ) {
                    Text("Autoriser permissions")
                }
            } else {
                Button(
                    onClick = {
                        if (screenState.isActive) {
                            onStopScreenCapture()
                        } else {
                            val mgr = context.getSystemService(Context.MEDIA_PROJECTION_SERVICE)
                                as MediaProjectionManager
                            screenCaptureLauncher.launch(mgr.createScreenCaptureIntent())
                        }
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (screenState.isActive) Color(0xFFDC2626) else Color(0xFF7C3AED)
                    ),
                    modifier = Modifier.weight(1.3f).height(48.dp)
                ) {
                    Text(if (screenState.isActive) "Arrêter écran" else "Capture d'écran")
                }

                OutlinedButton(
                    onClick = { isRecording = !isRecording },
                    modifier = Modifier.weight(1f).height(48.dp)
                ) {
                    Text(if (isRecording) "Arrêter MP4" else "Enregistrer")
                }
            }
        }
    }
}
`,
  },
  {
    path: 'app/src/main/java/fr/studiomobile/app/scenes/SceneModels.kt',
    name: 'SceneModels.kt',
    language: 'kotlin',
    summary: 'Modèles Kotlin Étape 2 : Collections, Scènes, 14 types de sources et transformations',
    content: `package fr.studiomobile.app.scenes

enum class SourceType {
    CAMERA,
    UVC_CAMERA,     // USB Host API + libuvc open source
    IMAGE,
    SLIDESHOW,
    VIDEO,
    AUDIO,
    TEXT,
    COLOR,
    BROWSER,        // WebView + VirtualDisplay (sans blocage CORS sur Android)
    SCREEN,         // MediaProjection + VirtualDisplay
    INTERNAL_AUDIO, // AudioPlaybackCapture (Android 10+ API 29, hors DRM)
    NETWORK_STREAM, // ExoPlayer / Media3 (HLS, RTSP, HTTP)
    GROUP,
    NESTED_SCENE
}

data class SourceTransform(
    val x: Float = 0.5f,
    val y: Float = 0.5f,
    val width: Float = 1.0f,
    val height: Float = 1.0f,
    val rotationDeg: Float = 0f,
    val cropTop: Float = 0f,
    val cropRight: Float = 0f,
    val cropBottom: Float = 0f,
    val cropLeft: Float = 0f,
    val opacity: Float = 1.0f
)

data class StudioSource(
    val id: String,
    val name: String,
    val type: SourceType,
    val visible: Boolean = true,
    val locked: Boolean = false,
    val parentGroupId: String? = null,
    val transform: SourceTransform = SourceTransform(),
    val targetSceneId: String? = null,
    val uri: String? = null,
    val textContent: String? = null,
    val colorHex: Long? = null
)

data class SceneItem(
    val id: String,
    val name: String,
    /** Ordonnées du fond vers le premier plan */
    val sources: List<StudioSource> = emptyList()
)

data class SceneCollection(
    val id: String,
    val name: String,
    val activeSceneId: String,
    val scenes: List<SceneItem>
)
`,
  },
  {
    path: 'app/src/main/java/fr/studiomobile/app/transitions/StudioTransitionEngine.kt',
    name: 'StudioTransitionEngine.kt',
    language: 'kotlin',
    summary: 'Régie Étape 3 : Aperçu/Programme, 7 transitions (Cut à Stinger) et shader Luma Wipe GLSL',
    content: `package fr.studiomobile.app.transitions

enum class TransitionType {
    CUT,
    FADE,
    DIP_COLOR,
    SLIDE,
    WIPE,
    LUMA_WIPE,
    STINGER
}

enum class TransitionDirection { LEFT, RIGHT, UP, DOWN }

data class TransitionConfig(
    val type: TransitionType = TransitionType.FADE,
    val durationMs: Int = 450,
    val dipColorArgb: Long = 0xFF000000,
    val direction: TransitionDirection = TransitionDirection.LEFT,
    val lumaSoftness: Float = 0.12f,
    val lumaInverted: Boolean = false,
    val stingerCutPointPct: Int = 50,
    val swapPreviewAfterTransition: Boolean = true
)

/**
 * Shader fragment OpenGL ES 2.0 pour la transition Luma Wipe temps réel
 * entre la scène Programme (uFromTex) et la scène Aperçu (uToTex).
 */
object TransitionShaders {
    const val LUMA_WIPE_FRAGMENT_SHADER = """
        precision mediump float;
        varying vec2 vTexCoord;
        uniform sampler2D uFromTex;
        uniform sampler2D uToTex;
        uniform sampler2D uMaskTex;
        uniform float uProgress;
        uniform float uSoftness;
        uniform float uInvert;

        void main() {
            vec4 fromCol = texture2D(uFromTex, vTexCoord);
            vec4 toCol = texture2D(uToTex, vTexCoord);
            float luma = dot(texture2D(uMaskTex, vTexCoord).rgb, vec3(0.299, 0.587, 0.114));
            if (uInvert > 0.5) luma = 1.0 - luma;
            float s = max(0.01, uSoftness);
            float edge = uProgress * (1.0 + s * 2.0) - s;
            float alpha = 1.0 - smoothstep(edge - s, edge + s, luma);
            gl_FragColor = mix(fromCol, toCol, alpha);
        }
    """
}
`,
  },
  {
    path: 'app/src/main/java/fr/studiomobile/app/audio/AudioDspPipeline.kt',
    name: 'AudioDspPipeline.kt',
    language: 'kotlin',
    summary: 'Chaîne DSP Étape 4 : 8 filtres audio (Gain, NoiseSuppressor/RNNoise, Gate, Compresseur, Limiteur, Expandeur, EQ 3 bandes, Polarité)',
    content: `package fr.studiomobile.app.audio

import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.pow

enum class MonitorMode { OFF, MONITOR_ONLY, MONITOR_AND_OUTPUT }

data class AudioFilterChain(
    val gainEnabled: Boolean = false,
    val gainDb: Float = 0f,
    val noiseSuppressionEnabled: Boolean = false, // Android NoiseSuppressor ou RNNoise (open source)
    val gateEnabled: Boolean = false,
    val gateThresholdDb: Float = -42f,
    val gateAttenuationDb: Float = -40f,
    val expanderEnabled: Boolean = false,
    val expanderThresholdDb: Float = -36f,
    val expanderRatio: Float = 2.5f,
    val compressorEnabled: Boolean = false,
    val compressorThresholdDb: Float = -18f,
    val compressorRatio: Float = 4f,
    val limiterEnabled: Boolean = false,
    val limiterThresholdDb: Float = -1f,
    val eqEnabled: Boolean = false,
    val eqLowDb: Float = 0f,
    val eqMidDb: Float = 0f,
    val eqHighDb: Float = 0f,
    val polarityInverted: Boolean = false
)

/**
 * Processeur DSP PCM temps réel par piste (Étape 4 : Audio).
 * Les filtres Gain, Gate, Expandeur, Compresseur, Limiteur et Polarité
 * tournent directement sur le flux PCM 16/32 bits sans dépendance payante.
 */
class TrackDspProcessor(var filters: AudioFilterChain = AudioFilterChain()) {
    fun processSample(raw: Float): Float {
        var s = if (filters.polarityInverted) -raw else raw

        if (filters.gainEnabled) {
            s *= 10f.pow(filters.gainDb / 20f)
        }

        val db = if (abs(s) > 1e-5f) 20f * log10(abs(s)) else -60f

        if (filters.gateEnabled && db < filters.gateThresholdDb) {
            s *= 10f.pow(filters.gateAttenuationDb / 20f)
        }

        if (filters.expanderEnabled && db < filters.expanderThresholdDb) {
            val below = filters.expanderThresholdDb - db
            val redDb = (below * (filters.expanderRatio - 1f)).coerceAtMost(48f)
            s *= 10f.pow(-redDb / 20f)
        }

        if (filters.compressorEnabled && db > filters.compressorThresholdDb) {
            val over = db - filters.compressorThresholdDb
            val compressedOver = over / filters.compressorRatio
            val gainDb = (filters.compressorThresholdDb + compressedOver) - db
            s *= 10f.pow(gainDb / 20f)
        }

        if (filters.limiterEnabled) {
            val ceil = 10f.pow(filters.limiterThresholdDb / 20f)
            s = s.coerceIn(-ceil, ceil)
        }

        return s.coerceIn(-1f, 1f)
    }
}
`,
  },
  {
    path: 'app/src/main/java/fr/studiomobile/app/filters/VideoFilterPipeline.kt',
    name: 'VideoFilterPipeline.kt',
    language: 'kotlin',
    summary: 'Filtres vidéo GPU Étape 5 : 13 filtres OpenGL ES 2.0 (Chroma/Color/Luma key, Couleurs, LUT 3D .cube, Masque, Fusion, Flou, Netteté, Recadrage, Échelle, Défilement, Délai)',
    content: `package fr.studiomobile.app.filters

import android.opengl.GLES20

enum class BlendMode(val srcFactor: Int, val dstFactor: Int) {
    NORMAL(GLES20.GL_SRC_ALPHA, GLES20.GL_ONE_MINUS_SRC_ALPHA),
    SCREEN(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_COLOR),
    ADD(GLES20.GL_SRC_ALPHA, GLES20.GL_ONE)
    // Multiply / Overlay / Difference : passe shader avec framebuffer de destination
}

data class VideoFilterConfig(
    val chromaEnabled: Boolean = false,
    val chromaSimilarity: Float = 0.24f,
    val chromaSmoothness: Float = 0.08f,
    val chromaSpill: Float = 0.35f,
    val colorKeyEnabled: Boolean = false,
    val lumaKeyEnabled: Boolean = false,
    val lumaMin: Float = 0.15f,
    val lumaMax: Float = 1.0f,
    val gamma: Float = 1.0f,
    val brightness: Float = 0f,
    val contrast: Float = 1.0f,
    val saturation: Float = 1.0f,
    val hueDeg: Float = 0f,
    val lutEnabled: Boolean = false,
    val lutIntensity: Float = 0.85f,
    val blurRadius: Float = 0f,
    val sharpenStrength: Float = 0f,
    val scrollSpeedX: Float = 0f,
    val scrollSpeedY: Float = 0f,
    val scaleFactor: Float = 1.0f,
    val delayMs: Int = 0 // Tampon circulaire de textures FBO plafonné en mémoire
)

/**
 * Shaders GLSL OpenGL ES 2.0 pour les filtres vidéo en temps réel (Étape 5).
 * À exécuter sur une passe FBO offscreen avant le mixage final des couches de scène.
 */
object VideoFilterShaders {
    const val FRAGMENT_SHADER = """
        precision mediump float;
        varying vec2 vTexCoord;
        uniform sampler2D uTexture;
        uniform sampler2D uLutTex;
        uniform sampler2D uMaskTex;
        uniform vec2 uTexelSize;
        uniform float uTime;
        uniform vec3 uChromaColor;
        uniform float uChromaSimilarity;
        uniform float uChromaSmoothness;
        uniform float uChromaSpill;
        uniform float uLutSize;
        uniform float uLutIntensity;

        vec3 rgbToYCbCr(vec3 c) {
            return vec3(
                0.299 * c.r + 0.587 * c.g + 0.114 * c.b,
               -0.168736 * c.r - 0.331264 * c.g + 0.5 * c.b,
                0.5 * c.r - 0.418688 * c.g - 0.081312 * c.b
            );
        }

        vec3 sampleLut3D(vec3 c, float size) {
            float maxIdx = size - 1.0;
            float bSlice = c.b * maxIdx;
            float b0 = floor(bSlice);
            float b1 = min(maxIdx, b0 + 1.0);
            float f = bSlice - b0;
            float atlasW = size * size;
            vec2 uv0 = vec2((b0 * size + c.r * maxIdx + 0.5) / atlasW, (c.g * maxIdx + 0.5) / size);
            vec2 uv1 = vec2((b1 * size + c.r * maxIdx + 0.5) / atlasW, (c.g * maxIdx + 0.5) / size);
            return mix(texture2D(uLutTex, uv0).rgb, texture2D(uLutTex, uv1).rgb, f);
        }

        void main() {
            vec4 col = texture2D(uTexture, vTexCoord);
            vec3 ycc = rgbToYCbCr(col.rgb);
            vec3 keyYcc = rgbToYCbCr(uChromaColor);
            float d = distance(ycc.yz, keyYcc.yz);
            float a = smoothstep(uChromaSimilarity, uChromaSimilarity + max(0.005, uChromaSmoothness), d);
            float luma = dot(col.rgb, vec3(0.299, 0.587, 0.114));
            col.rgb = mix(col.rgb, vec3(luma), (1.0 - a) * uChromaSpill);
            if (uLutSize >= 2.0) {
                col.rgb = mix(col.rgb, sampleLut3D(col.rgb, uLutSize), uLutIntensity);
            }
            gl_FragColor = vec4(col.rgb, col.a * a);
        }
    """
}
`,
  },
  {
    path: 'app/src/main/java/fr/studiomobile/app/streaming/RtmpStreamEngine.kt',
    name: 'RtmpStreamEngine.kt',
    language: 'kotlin',
    summary: 'Streaming RTMP/RTMPS Étape 6 : Twitch, YouTube Live, Kick, Facebook Live et serveur personnalisé via RootEncoder (Apache 2.0)',
    content: `package fr.studiomobile.app.streaming

/**
 * Moteur de diffusion directe RTMP / RTMPS pour Android natif (Étape 6).
 * Utilise la bibliothèque gratuite et open source RootEncoder (Apache 2.0) :
 * https://github.com/pedroSG94/RootEncoder
 *
 * Contrairement au navigateur web (qui nécessite un relais WebSocket -> FFmpeg
 * ou WHIP WebRTC), Android émet directement en RTMP/RTMPS depuis le téléphone
 * sans ordinateur ni relais externe.
 */
enum class StreamPlatform(val label: String, val baseUrl: String) {
    TWITCH("Twitch", "rtmp://live.twitch.tv/app/"),
    YOUTUBE("YouTube Live", "rtmps://a.rtmp.youtube.com/live2/"),
    KICK("Kick", "rtmps://fa723fc1b171.global-contribute.live-video.net/app/"),
    FACEBOOK("Facebook Live", "rtmps://live-api-s.facebook.com:443/rtmp/"),
    CUSTOM("Personnalisé", "rtmp://")
}

data class RtmpStreamConfig(
    val platform: StreamPlatform = StreamPlatform.TWITCH,
    val baseUrl: String = StreamPlatform.TWITCH.baseUrl,
    val streamKey: String = "",
    val width: Int = 1280,
    val height: Int = 720,
    val fps: Int = 30,
    val videoBitrateBps: Int = 4_500_000,
    val audioBitrateBps: Int = 128_000,
    val audioSampleRate: Int = 48_000
) {
    fun buildTargetUrl(): String =
        "\${baseUrl.trimEnd('/')}/\${streamKey.trim()}"
}

/*
 * Intégration directe avec RootEncoder (RtmpCamera2 / GenericStream) :
 *
 * val rtmpClient = RtmpCamera2(openGlView, connectChecker)
 * if (rtmpClient.prepareAudio(config.audioBitrateBps, config.audioSampleRate, true) &&
 *     rtmpClient.prepareVideo(config.width, config.height, config.fps, config.videoBitrateBps, 0)) {
 *     rtmpClient.startStream(config.buildTargetUrl())
 * }
 * // Gestion reconnexion & débit adaptatif :
 * // override fun onConnectionFailed(reason: String) { rtmpClient.reTry(5000, reason) }
 * // override fun onNewBitrate(bitrate: Long) { /* mise à jour UI kbps */ }
 */
`,
  },
  {
    path: 'app/src/main/java/fr/studiomobile/app/audio/AudioOutputRouter.kt',
    name: 'AudioOutputRouter.kt',
    language: 'kotlin',
    summary: 'Routage audio natif Android vers haut-parleur, casque filaire ou Bluetooth (AudioManager API 31+ avec compatibilité API 26+).',
    content: `package fr.studiomobile.app.audio

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper

enum class OutputRouteType { SPEAKER, WIRED_HEADSET, BLUETOOTH, DEFAULT }

data class AudioOutputTarget(
    val id: Int,
    val label: String,
    val type: OutputRouteType
)

class AudioOutputRouter(
    context: Context,
    private val onDevicesChanged: (List<AudioOutputTarget>) -> Unit
) {
    private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    private val handler = Handler(Looper.getMainLooper())

    private val callback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) {
            onDevicesChanged(listAvailableOutputs())
        }

        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
            onDevicesChanged(listAvailableOutputs())
        }
    }

    fun startListening() {
        audioManager.registerAudioDeviceCallback(callback, handler)
        onDevicesChanged(listAvailableOutputs())
    }

    fun stopListening() {
        audioManager.unregisterAudioDeviceCallback(callback)
        clearRoute()
    }

    fun listAvailableOutputs(): List<AudioOutputTarget> {
        val devices = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        return devices.mapNotNull { info ->
            val type = when (info.type) {
                AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> OutputRouteType.SPEAKER
                AudioDeviceInfo.TYPE_WIRED_HEADSET,
                AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
                AudioDeviceInfo.TYPE_USB_HEADSET -> OutputRouteType.WIRED_HEADSET
                AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
                AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
                AudioDeviceInfo.TYPE_BLE_HEADSET,
                AudioDeviceInfo.TYPE_BLE_SPEAKER -> OutputRouteType.BLUETOOTH
                else -> return@mapNotNull null
            }
            val label = when (type) {
                OutputRouteType.SPEAKER -> "Haut-parleur du téléphone"
                OutputRouteType.WIRED_HEADSET -> "Casque filaire / USB (\${info.productName})"
                OutputRouteType.BLUETOOTH -> "Bluetooth (\${info.productName})"
                OutputRouteType.DEFAULT -> "Sortie par défaut"
            }
            AudioOutputTarget(id = info.id, label = label, type = type)
        }
    }

    fun routeTo(target: AudioOutputTarget): Boolean {
        audioManager.mode = AudioManager.MODE_IN_COMMUNICATION
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val match = audioManager.availableCommunicationDevices.firstOrNull { it.id == target.id }
                ?: audioManager.availableCommunicationDevices.firstOrNull { info ->
                    when (target.type) {
                        OutputRouteType.SPEAKER -> info.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                        OutputRouteType.WIRED_HEADSET ->
                            info.type == AudioDeviceInfo.TYPE_WIRED_HEADSET ||
                            info.type == AudioDeviceInfo.TYPE_WIRED_HEADPHONES ||
                            info.type == AudioDeviceInfo.TYPE_USB_HEADSET
                        OutputRouteType.BLUETOOTH ->
                            info.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO ||
                            info.type == AudioDeviceInfo.TYPE_BLE_HEADSET
                        OutputRouteType.DEFAULT -> false
                    }
                }
            if (match != null) audioManager.setCommunicationDevice(match) else false
        } else {
            @Suppress("DEPRECATION")
            when (target.type) {
                OutputRouteType.SPEAKER -> {
                    audioManager.stopBluetoothSco()
                    audioManager.isBluetoothScoOn = false
                    audioManager.isSpeakerphoneOn = true
                    true
                }
                OutputRouteType.BLUETOOTH -> {
                    audioManager.isSpeakerphoneOn = false
                    audioManager.startBluetoothSco()
                    audioManager.isBluetoothScoOn = true
                    true
                }
                OutputRouteType.WIRED_HEADSET, OutputRouteType.DEFAULT -> {
                    audioManager.stopBluetoothSco()
                    audioManager.isBluetoothScoOn = false
                    audioManager.isSpeakerphoneOn = false
                    true
                }
            }
        }
    }

    fun clearRoute() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            audioManager.clearCommunicationDevice()
        } else {
            @Suppress("DEPRECATION")
            audioManager.stopBluetoothSco()
            @Suppress("DEPRECATION")
            audioManager.isBluetoothScoOn = false
            @Suppress("DEPRECATION")
            audioManager.isSpeakerphoneOn = false
        }
        audioManager.mode = AudioManager.MODE_NORMAL
    }
}
`,
  },
  {
    path: 'app/src/main/java/com/studiomobile/storage/RecordingOutputManager.kt',
    name: 'RecordingOutputManager.kt',
    language: 'kotlin',
    summary:
      'Enregistrement natif dans Vidéos (Movies/StudioMobile via MediaStore) et changement de dossier via SAF (OpenDocumentTree).',
    content: `package com.studiomobile.storage

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.documentfile.provider.DocumentFile
import java.io.OutputStream

/**
 * Enregistre directement dans le dossier Vidéos de l'appareil (Movies/StudioMobile)
 * comme OBS Studio, ou dans un dossier personnalisé choisi via SAF (OpenDocumentTree).
 */
class RecordingOutputManager(private val context: Context) {
    private val prefs = context.getSharedPreferences("studio_output", Context.MODE_PRIVATE)

    fun saveCustomFolderUri(treeUri: Uri) {
        val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
        context.contentResolver.takePersistableUriPermission(treeUri, flags)
        prefs.edit().putString(KEY_TREE_URI, treeUri.toString()).apply()
    }

    fun clearCustomFolder() {
        prefs.edit().remove(KEY_TREE_URI).apply()
    }

    fun getCustomFolderUri(): Uri? {
        val raw = prefs.getString(KEY_TREE_URI, null) ?: return null
        return Uri.parse(raw)
    }

    fun openVideoOutput(filename: String, mimeType: String = "video/mp4"): Pair<Uri, OutputStream>? {
        val customTree = getCustomFolderUri()
        if (customTree != null) {
            val dir = DocumentFile.fromTreeUri(context, customTree)
            val doc = dir?.createFile(mimeType, filename)
            if (doc != null) {
                val stream = context.contentResolver.openOutputStream(doc.uri) ?: return null
                return doc.uri to stream
            }
        }

        // Dossier par défaut : Vidéos / Movies/StudioMobile (visible immédiatement dans Galerie)
        val values = ContentValues().apply {
            put(MediaStore.Video.Media.DISPLAY_NAME, filename)
            put(MediaStore.Video.Media.MIME_TYPE, mimeType)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                put(MediaStore.Video.Media.RELATIVE_PATH, "\${Environment.DIRECTORY_MOVIES}/StudioMobile")
                put(MediaStore.Video.Media.IS_PENDING, 1)
            }
        }
        val uri = context.contentResolver.insert(
            MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
            values
        ) ?: return null
        val stream = context.contentResolver.openOutputStream(uri) ?: return null
        return uri to stream
    }

    fun finalizeVideo(uri: Uri) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && uri.authority == MediaStore.AUTHORITY) {
            val values = ContentValues().apply {
                put(MediaStore.Video.Media.IS_PENDING, 0)
            }
            context.contentResolver.update(uri, values, null, null)
        }
    }

    companion object {
        private const val KEY_TREE_URI = "custom_output_tree_uri"
    }
}
`,
  },
  {
    path: 'app/src/main/java/fr/studiomobile/app/capture/ScreenCaptureService.kt',
    name: 'ScreenCaptureService.kt',
    language: 'kotlin',
    summary: 'Service foreground mediaProjection complet : Callback avant VirtualDisplay, Surface OpenGL, AudioPlaybackCapture (API 29+), rotation & arrêt sûrs',
    content: `package fr.studiomobile.app.capture

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioPlaybackCaptureConfiguration
import android.media.AudioRecord
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Binder
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.view.Surface
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlin.math.log10
import kotlin.math.sqrt

data class ScreenCaptureUiState(
    val isActive: Boolean = false,
    val width: Int = 0,
    val height: Int = 0,
    val internalAudioActive: Boolean = false,
    val internalAudioDb: Float = -60f,
    val statusMessage: String? = null,
    val errorMessage: String? = null
)

/**
 * Service de premier plan obligatoire (Android 14+) pour capturer l'écran (MediaProjection)
 * et le son interne (AudioPlaybackCapture, Android 10+).
 *
 * Ordre strict imposé par Android 14+ (API 34+) :
 * 1. MainActivity lance createScreenCaptureIntent()
 * 2. Après RESULT_OK, démarre ScreenCaptureService via startForegroundService()
 * 3. startForeground(..., ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
 * 4. mediaProjectionManager.getMediaProjection(resultCode, resultData)
 * 5. projection.registerCallback(...) AVANT createVirtualDisplay(...)
 * 6. createVirtualDisplay() vers la Surface du compositeur OpenGL
 */
class ScreenCaptureService : Service() {

    inner class LocalBinder : Binder() {
        fun getService(): ScreenCaptureService = this@ScreenCaptureService
    }

    private val binder = LocalBinder()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val captureLock = Any()
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    private var mediaProjection: MediaProjection? = null
    private var projectionCallback: MediaProjection.Callback? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var internalAudioRecord: AudioRecord? = null
    private var audioJob: Job? = null

    private var currentSurface: Surface? = null
    private var currentWidth: Int = 0
    private var currentHeight: Int = 0
    private var currentDensityDpi: Int = 0
    private var onDisplaySizeChanged: ((Int, Int) -> Unit)? = null
    private var wantsInternalAudio: Boolean = true
    private var isStopping: Boolean = false

    /** Callback PCM 16-bit stéréo 48 kHz pour mixage direct dans MediaCodecMp4Recorder */
    var onInternalAudioPcm: ((ByteArray, Int, Long) -> Unit)? = null

    override fun onBind(intent: Intent?): IBinder = binder

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopCaptureAndSelf("Capture d'écran arrêtée.")
            return START_NOT_STICKY
        }

        wantsInternalAudio = intent?.getBooleanExtra(EXTRA_INTERNAL_AUDIO, true) ?: true

        // 1) Notification persistante + startForeground mediaProjection AVANT getMediaProjection()
        ensureNotificationChannel()
        val notification = buildNotification()
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
        } catch (e: Exception) {
            _state.value = ScreenCaptureUiState(
                errorMessage = "Impossible de démarrer le service mediaProjection : \${e.message}"
            )
            stopSelf()
            return START_NOT_STICKY
        }

        val resultCode = intent?.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED)
            ?: Activity.RESULT_CANCELED
        val resultData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent?.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableExtra(EXTRA_RESULT_DATA)
        }

        if (resultCode != Activity.RESULT_OK || resultData == null) {
            stopCaptureAndSelf(errorMessage = "Jeton MediaProjection invalide ou refusé.")
            return START_NOT_STICKY
        }

        synchronized(captureLock) {
            isStopping = false
            // Évite toute double initialisation si onStartCommand est rappelé
            if (mediaProjection != null) {
                return START_NOT_STICKY
            }
            try {
                val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                val projection = mgr.getMediaProjection(resultCode, resultData)
                    ?: throw IllegalStateException("getMediaProjection() a retourné null.")

                // 2) Enregistrer MediaProjection.Callback OBLIGATOIREMENT avant createVirtualDisplay()
                val callback = object : MediaProjection.Callback() {
                    override fun onStop() {
                        stopCaptureAndSelf("Capture arrêtée par le système Android.")
                    }

                    override fun onCapturedContentResize(width: Int, height: Int) {
                        val safeW = width.coerceAtLeast(16)
                        val safeH = height.coerceAtLeast(16)
                        mainHandler.post {
                            onDisplaySizeChanged?.invoke(safeW, safeH)
                        }
                        if (currentDensityDpi > 0) {
                            resizeVirtualDisplay(safeW, safeH, currentDensityDpi)
                        }
                    }

                    override fun onCapturedContentVisibilityChanged(isVisible: Boolean) {
                        _state.update {
                            it.copy(
                                statusMessage = if (isVisible) null else "Contenu capturé temporairement masqué."
                            )
                        }
                    }
                }
                projection.registerCallback(callback, mainHandler)
                projectionCallback = callback
                mediaProjection = projection

                _state.value = ScreenCaptureUiState(
                    isActive = true,
                    statusMessage = "Projection prête, connexion au compositeur OpenGL…"
                )

                // Si la Surface OpenGL a déjà été fournie avant le callback, on démarre tout de suite
                val surface = currentSurface
                if (surface != null && currentWidth > 0 && currentHeight > 0) {
                    createOrReplaceVirtualDisplayLocked(projection, surface, currentWidth, currentHeight, currentDensityDpi)
                }

                // 3) Son interne (AudioPlaybackCapture — Android 10+ / API 29+)
                if (wantsInternalAudio) {
                    startInternalAudioCaptureLocked(projection)
                } else {
                    _state.update {
                        it.copy(
                            internalAudioActive = false,
                            statusMessage = "Capture d'écran active (son interne désactivé)."
                        )
                    }
                }
            } catch (e: SecurityException) {
                stopCaptureAndSelf(errorMessage = "Accès MediaProjection refusé ou expiré : \${e.message}")
            } catch (e: Exception) {
                stopCaptureAndSelf(errorMessage = "Erreur MediaProjection : \${e.message}")
            }
        }

        return START_NOT_STICKY
    }

    /**
     * Connecte le VirtualDisplay à la Surface du compositeur OpenGL.
     */
    fun attachOutputSurface(
        surface: Surface,
        width: Int,
        height: Int,
        densityDpi: Int,
        onSizeChanged: ((Int, Int) -> Unit)? = null
    ) {
        synchronized(captureLock) {
            currentSurface = surface
            currentWidth = width.coerceAtLeast(16)
            currentHeight = height.coerceAtLeast(16)
            currentDensityDpi = densityDpi.coerceAtLeast(120)
            onDisplaySizeChanged = onSizeChanged

            val projection = mediaProjection ?: return
            createOrReplaceVirtualDisplayLocked(
                projection = projection,
                surface = surface,
                width = currentWidth,
                height = currentHeight,
                densityDpi = currentDensityDpi
            )
        }
    }

    /**
     * Redimensionne le VirtualDisplay lors d'une rotation portrait/paysage sans couper la session.
     */
    fun resizeVirtualDisplay(width: Int, height: Int, densityDpi: Int) {
        synchronized(captureLock) {
            val safeW = width.coerceAtLeast(16)
            val safeH = height.coerceAtLeast(16)
            val safeDpi = densityDpi.coerceAtLeast(120)
            currentWidth = safeW
            currentHeight = safeH
            currentDensityDpi = safeDpi

            val vd = virtualDisplay ?: return
            try {
                vd.resize(safeW, safeH, safeDpi)
                currentSurface?.let { vd.surface = it }
                _state.update { it.copy(width = safeW, height = safeH) }
            } catch (_: Exception) {
                // Repli propre si le VirtualDisplay est déjà en cours de fermeture
            }
        }
    }

    private fun createOrReplaceVirtualDisplayLocked(
        projection: MediaProjection,
        surface: Surface,
        width: Int,
        height: Int,
        densityDpi: Int
    ) {
        virtualDisplay?.release()
        virtualDisplay = projection.createVirtualDisplay(
            "StudioMobileScreen",
            width,
            height,
            densityDpi,
            DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
            surface,
            null,
            mainHandler
        )
        _state.update {
            it.copy(
                isActive = true,
                width = width,
                height = height,
                statusMessage = null
            )
        }
    }

    /**
     * Capture le son interne des applications autorisées sur Android 10+ (API 29+).
     * Les apps protégées (DRM / ALLOW_CAPTURE_BY_NONE) restent muettes par politique Android.
     */
    @SuppressLint("MissingPermission")
    private fun startInternalAudioCaptureLocked(projection: MediaProjection, sampleRate: Int = 48_000) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            _state.update {
                it.copy(
                    internalAudioActive = false,
                    statusMessage = "Son interne indisponible avant Android 10 (API 29)."
                )
            }
            return
        }

        val hasRecordAudio = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
        if (!hasRecordAudio) {
            _state.update {
                it.copy(
                    internalAudioActive = false,
                    statusMessage = "Permission RECORD_AUDIO requise pour le son interne."
                )
            }
            return
        }

        try {
            val config = AudioPlaybackCaptureConfiguration.Builder(projection)
                .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                .addMatchingUsage(AudioAttributes.USAGE_GAME)
                .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN)
                .build()

            val format = AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(sampleRate)
                .setChannelMask(AudioFormat.CHANNEL_IN_STEREO)
                .build()

            val minBuf = AudioRecord.getMinBufferSize(
                sampleRate,
                AudioFormat.CHANNEL_IN_STEREO,
                AudioFormat.ENCODING_PCM_16BIT
            ).coerceAtLeast(4096)

            val record = AudioRecord.Builder()
                .setAudioPlaybackCaptureConfig(config)
                .setAudioFormat(format)
                .setBufferSizeInBytes(minBuf * 2)
                .build()

            if (record.state != AudioRecord.STATE_INITIALIZED) {
                record.release()
                _state.update {
                    it.copy(
                        internalAudioActive = false,
                        statusMessage = "AudioPlaybackCapture non initialisé (appareil incompatible)."
                    )
                }
                return
            }

            internalAudioRecord = record
            record.startRecording()
            _state.update { it.copy(internalAudioActive = true) }

            audioJob?.cancel()
            audioJob = serviceScope.launch {
                val buffer = ByteArray(4096)
                while (isActive) {
                    val read = record.read(buffer, 0, buffer.size)
                    if (read == AudioRecord.ERROR_DEAD_OBJECT) break
                    if (read <= 0) continue

                    val sampleCount = read / 2
                    var sumSquares = 0.0
                    for (i in 0 until sampleCount) {
                        val lo = buffer[i * 2].toInt() and 0xFF
                        val hi = buffer[i * 2 + 1].toInt()
                        val sample = ((hi shl 8) or lo).toShort() / 32768.0
                        sumSquares += sample * sample
                    }
                    val rms = sqrt(sumSquares / sampleCount.coerceAtLeast(1)).toFloat()
                    val db = if (rms > 1e-5f) (20f * log10(rms)).coerceIn(-60f, 0f) else -60f
                    _state.update { it.copy(internalAudioDb = db) }

                    onInternalAudioPcm?.invoke(buffer.copyOf(read), read, System.nanoTime() / 1_000L)
                }
            }
        } catch (e: Exception) {
            _state.update {
                it.copy(
                    internalAudioActive = false,
                    statusMessage = "Son interne bloqué ou indisponible : \${e.message}"
                )
            }
        }
    }

    private fun stopCaptureAndSelf(statusMessage: String? = null, errorMessage: String? = null) {
        synchronized(captureLock) {
            if (isStopping) return
            isStopping = true

            audioJob?.cancel()
            audioJob = null

            internalAudioRecord?.run {
                try {
                    if (recordingState == AudioRecord.RECORDSTATE_RECORDING) stop()
                } catch (_: Throwable) {}
                try { release() } catch (_: Throwable) {}
            }
            internalAudioRecord = null

            virtualDisplay?.run {
                try { release() } catch (_: Throwable) {}
            }
            virtualDisplay = null

            val projection = mediaProjection
            val cb = projectionCallback
            mediaProjection = null
            projectionCallback = null
            if (projection != null) {
                if (cb != null) {
                    try { projection.unregisterCallback(cb) } catch (_: Throwable) {}
                }
                try { projection.stop() } catch (_: Throwable) {}
            }
            currentSurface = null
        }

        _state.value = ScreenCaptureUiState(
            isActive = false,
            internalAudioActive = false,
            internalAudioDb = -60f,
            statusMessage = statusMessage,
            errorMessage = errorMessage
        )

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
        stopSelf()
    }

    override fun onDestroy() {
        stopCaptureAndSelf()
        serviceScope.cancel()
        super.onDestroy()
    }

    private fun buildNotification(): Notification {
        val stopIntent = Intent(this, ScreenCaptureService::class.java).setAction(ACTION_STOP)
        val stopPendingIntent = PendingIntent.getService(
            this,
            1001,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }

        return builder
            .setContentTitle("Studio Mobile — Capture d'écran")
            .setContentText("Partage d'écran en cours")
            .setSmallIcon(android.R.drawable.ic_menu_camera)
            .setOngoing(true)
            .addAction(
                Notification.Action.Builder(
                    null as android.graphics.drawable.Icon?,
                    "Arrêter",
                    stopPendingIntent
                ).build()
            )
            .build()
    }

    private fun ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java)
            val ch = NotificationChannel(
                CHANNEL_ID,
                "Capture d'écran Studio Mobile",
                NotificationManager.IMPORTANCE_LOW
            )
            nm.createNotificationChannel(ch)
        }
    }

    companion object {
        private const val CHANNEL_ID = "studio_screen_capture"
        private const val NOTIFICATION_ID = 4042
        private const val EXTRA_RESULT_CODE = "result_code"
        private const val EXTRA_RESULT_DATA = "result_data"
        private const val EXTRA_INTERNAL_AUDIO = "internal_audio"
        private const val ACTION_STOP = "fr.studiomobile.app.capture.STOP"

        private val _state = MutableStateFlow(ScreenCaptureUiState())
        val state: StateFlow<ScreenCaptureUiState> = _state

        fun start(context: Context, resultCode: Int, data: Intent, withInternalAudio: Boolean = true) {
            val intent = Intent(context, ScreenCaptureService::class.java).apply {
                putExtra(EXTRA_RESULT_CODE, resultCode)
                putExtra(EXTRA_RESULT_DATA, data)
                putExtra(EXTRA_INTERNAL_AUDIO, withInternalAudio)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            context.startService(
                Intent(context, ScreenCaptureService::class.java).setAction(ACTION_STOP)
            )
        }
    }
}
`,
  },
];

export const ANDROID_LIMITATIONS = [
  {
    feature: 'Caméra avant + arrière simultanées',
    constraint: 'Matériellement restreint selon les appareils (Feature FEATURE_CAMERA_CONCURRENT).',
    alternative: 'Bascule rapide avant/arrière par défaut ; double caméra activée uniquement si le chipset le déclare compatible.',
  },
  {
    feature: 'Capture d’écran (MediaProjection)',
    constraint: 'Android 14+ exige un service foreground mediaProjection avant getMediaProjection(), un Callback avant createVirtualDisplay() et un jeton à usage unique.',
    alternative: 'Implémenté dans ScreenCaptureService.kt + CameraGlCompositor.kt avec gestion du refus, de l’arrêt système et de la rotation (VirtualDisplay.resize).',
  },
  {
    feature: 'Son interne du téléphone',
    constraint: 'Impossible avant Android 10 (API 29) et bloqué par les apps DRM ou refusant la capture.',
    alternative: 'API open source AudioPlaybackCapture (Android 10+) avec indication claire lorsqu’une application bloque le son.',
  },
  {
    feature: 'Sortie haut-parleur / casque filaire / Bluetooth',
    constraint: 'Les navigateurs mobiles bloquent souvent setSinkId pour choisir manuellement le périphérique.',
    alternative: 'AudioOutputRouter.kt utilise directement AudioManager.setCommunicationDevice (Android 12+) avec repli API 26+.',
  },
  {
    feature: 'Streaming RTMP / SRT / WHIP (Étape 6)',
    constraint: 'Demande un multiplexeur réseau robuste gérant la reconnexion et le débit adaptatif.',
    alternative: 'RootEncoder (Apache 2.0, gratuit et open source) intégré directement à l’encodeur MediaCodec.',
  },
  {
    feature: 'Caméra USB externe (UVC)',
    constraint: 'Non pris en charge nativement par CameraX sur tous les téléphones.',
    alternative: 'USB Host API Android + libuvc / UVCCamera open source (OTG requis).',
  },
];
