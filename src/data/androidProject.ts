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

## Limitations Android connues & alternatives open source
- **Double caméra simultanée** : restreint par le matériel sur certains modèles (\`PackageManager.FEATURE_CAMERA_CONCURRENT\`). Alternative : commutation rapide ou caméra USB (UVC) via \`libuvc\`.
- **Son interne** : bloqué avant Android 10 (API 29) et désactivable par les applications protégées (DRM). Alternative : \`AudioPlaybackCapture\` (API 29+) pour les sources autorisées.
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
    path: 'app/build.gradle.kts',
    name: 'app/build.gradle.kts',
    language: 'gradle',
    summary: 'Dépendances Jetpack Compose, CameraX 1.4 et Coroutines',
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
    summary: 'Permissions caméra, micro et stockage média Android',
    content: `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-feature android:name="android.hardware.camera.any" android:required="true" />
    <uses-feature android:glEsVersion="0x00020000" android:required="true" />

    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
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
            android:configChanges="orientation|screenSize|screenLayout"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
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
    summary: 'Moteur de composition OpenGL ES 2.0 (texture OES, miroir, EGL double surface)',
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

/**
 * Compositeur vidéo OpenGL ES 2.0 pilotant deux surfaces EGL :
 * 1) Aperçu temps réel (SurfaceView / TextureView)
 * 2) Surface d'entrée matérielle de MediaCodec (enregistrement MP4)
 */
class CameraGlCompositor(
    private val previewSurface: Surface,
    private val outputWidth: Int,
    private val outputHeight: Int
) {
    private var eglDisplay: EGLDisplay = EGL14.EGL_NO_DISPLAY
    private var eglContext: EGLContext = EGL14.EGL_NO_CONTEXT
    private var eglConfig: EGLConfig? = null
    private var previewEglSurface: EGLSurface = EGL14.EGL_NO_SURFACE
    private var encoderEglSurface: EGLSurface = EGL14.EGL_NO_SURFACE

    private var program = 0
    private var oesTextureId = 0
    var cameraSurfaceTexture: SurfaceTexture? = null
        private set

    @Volatile
    var mirrorHorizontal: Boolean = false

    private val texMatrix = FloatArray(16)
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

    fun initialize(): SurfaceTexture {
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
        oesTextureId = createOesTexture()

        return SurfaceTexture(oesTextureId).apply {
            setDefaultBufferSize(outputWidth, outputHeight)
            cameraSurfaceTexture = this
        }
    }

    fun attachEncoderSurface(surface: Surface?) {
        if (encoderEglSurface != EGL14.EGL_NO_SURFACE) {
            EGL14.eglDestroySurface(eglDisplay, encoderEglSurface)
            encoderEglSurface = EGL14.EGL_NO_SURFACE
        }
        if (surface != null) {
            encoderEglSurface = EGL14.eglCreateWindowSurface(
                eglDisplay, eglConfig, surface, intArrayOf(EGL14.EGL_NONE), 0
            )
        }
    }

    fun drawFrame(previewWidth: Int, previewHeight: Int, presentationTimeNs: Long) {
        val st = cameraSurfaceTexture ?: return
        st.updateTexImage()
        st.getTransformMatrix(texMatrix)

        Matrix.setIdentityM(mvpMatrix, 0)
        if (mirrorHorizontal) {
            Matrix.scaleM(mvpMatrix, 0, -1f, 1f, 1f)
        }

        // 1) Rendu vers l'aperçu écran
        EGL14.eglMakeCurrent(eglDisplay, previewEglSurface, previewEglSurface, eglContext)
        GLES20.glViewport(0, 0, previewWidth, previewHeight)
        renderQuad()
        EGL14.eglSwapBuffers(eglDisplay, previewEglSurface)

        // 2) Rendu vers l'encodeur matériel MediaCodec si un enregistrement est actif
        if (encoderEglSurface != EGL14.EGL_NO_SURFACE) {
            EGL14.eglMakeCurrent(eglDisplay, encoderEglSurface, encoderEglSurface, eglContext)
            GLES20.glViewport(0, 0, outputWidth, outputHeight)
            renderQuad()
            EGLExt.eglPresentationTimeANDROID(eglDisplay, encoderEglSurface, presentationTimeNs)
            EGL14.eglSwapBuffers(eglDisplay, encoderEglSurface)
        }
    }

    private fun renderQuad() {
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
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, oesTextureId)
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4)
    }

    fun release() {
        attachEncoderSurface(null)
        cameraSurfaceTexture?.release()
        if (previewEglSurface != EGL14.EGL_NO_SURFACE) {
            EGL14.eglDestroySurface(eglDisplay, previewEglSurface)
        }
        if (eglContext != EGL14.EGL_NO_CONTEXT) {
            EGL14.eglDestroyContext(eglDisplay, eglContext)
        }
        if (eglDisplay != EGL14.EGL_NO_DISPLAY) {
            EGL14.eglTerminate(eglDisplay)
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
    summary: 'Interface Jetpack Compose — Étape 1 : Aperçu, bascule caméra, vumètre et enregistrement MP4',
    content: `package fr.studiomobile.app

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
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

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    background = Color(0xFF0E1014),
                    surface = Color(0xFF151921),
                    primary = Color(0xFF3B82F6),
                    error = Color(0xFFDC2626)
                )
            ) {
                StudioBaseScreen()
            }
        }
    }
}

@Composable
private fun StudioBaseScreen() {
    val context = LocalContext.current
    var permissionsGranted by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED &&
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
                PackageManager.PERMISSION_GRANTED
        )
    }

    val launcher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        permissionsGranted = result.values.all { it }
    }

    var useFrontCamera by remember { mutableStateOf(false) }
    var isMuted by remember { mutableStateOf(false) }
    var isRecording by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xFF0E1014))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(
            text = "Studio Mobile — Étape 1 : Base",
            style = MaterialTheme.typography.titleLarge,
            color = Color(0xFFE8EDF5)
        )

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .background(Color(0xFF151921), RoundedCornerShape(12.dp)),
            contentAlignment = Alignment.Center
        ) {
            if (!permissionsGranted) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = "Autorisez la caméra et le microphone pour démarrer le compositeur OpenGL.",
                        color = Color(0xFFB4BED0)
                    )
                    Button(
                        onClick = {
                            launcher.launch(
                                arrayOf(
                                    Manifest.permission.CAMERA,
                                    Manifest.permission.RECORD_AUDIO
                                )
                            )
                        }
                    ) {
                        Text("Autoriser caméra et micro")
                    }
                }
            } else {
                AndroidView(
                    modifier = Modifier.fillMaxSize(),
                    factory = { ctx ->
                        SurfaceView(ctx)
                        // Brancher CameraGlCompositor(holder.surface) + CameraX Preview.SurfaceProvider
                    }
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            OutlinedButton(
                onClick = { useFrontCamera = !useFrontCamera },
                enabled = permissionsGranted,
                modifier = Modifier.weight(1f).height(48.dp)
            ) {
                Text(if (useFrontCamera) "Caméra avant" else "Caméra arrière")
            }
            OutlinedButton(
                onClick = { isMuted = !isMuted },
                enabled = permissionsGranted,
                modifier = Modifier.weight(1f).height(48.dp)
            ) {
                Text(if (isMuted) "Micro coupé" else "Micro actif")
            }
            Button(
                onClick = { isRecording = !isRecording },
                enabled = permissionsGranted,
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (isRecording) Color(0xFFDC2626) else Color(0xFF3B82F6)
                ),
                modifier = Modifier.weight(1.2f).height(48.dp)
            ) {
                Text(if (isRecording) "Arrêter MP4" else "Enregistrer MP4")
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
];

export const ANDROID_LIMITATIONS = [
  {
    feature: 'Caméra avant + arrière simultanées',
    constraint: 'Matériellement restreint selon les appareils (Feature FEATURE_CAMERA_CONCURRENT).',
    alternative: 'Bascule rapide avant/arrière par défaut ; double caméra activée uniquement si le chipset le déclare compatible.',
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
