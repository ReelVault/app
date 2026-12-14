package expo.modules.reelvaultdecoders

import android.content.Context
import android.hardware.display.DisplayManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.media.MediaCodecInfo
import android.media.MediaCodecInfo.CodecCapabilities
import android.media.MediaCodecInfo.CodecProfileLevel
import android.media.MediaCodecList
import android.media.MediaFormat
import android.os.Build
import android.util.Log
import android.view.Display
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Direct play is judged on what the decoder can really sustain: 1080p at 30 fps. Vendor
// profile/level tables are unreliable (many TV SoCs report level 0 or understate it), so they
// only decide the profile (8 vs 10-bit), never the performance.
private const val PROBE_WIDTH = 1920
private const val PROBE_HEIGHT = 1080
private const val PROBE_FRAME_RATE = 30.0

class ReelvaultDecodersModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("ReelvaultDecoders")

        AsyncFunction("videoCodecs") { timed("videoCodecs") { detectVideoCodecs() } }
        AsyncFunction("audioCodecs") { timed("audioCodecs") { detectAudioCodecs() } }
        AsyncFunction("hdrTransfers") { timed("hdrTransfers") { detectHdrTransfers(appContext.reactContext) } }
        Function("report") { buildReport(appContext.reactContext) }
    }
}

private inline fun timed(label: String, block: () -> List<String>): List<String> {
    val started = System.nanoTime()
    val result = block()
    Log.d("ReelvaultDecoders", "$label probe ${(System.nanoTime() - started) / 1_000_000} ms")
    return result
}

private val allDecoders: List<MediaCodecInfo> by lazy {
    runCatching { MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos.filter { !it.isEncoder } }.getOrDefault(emptyList())
}

private fun decoders(
    mime: String,
    hardwareOnly: Boolean,
): List<CodecCapabilities> =
    allDecoders
        .filter { codecInfo ->
            codecInfo.supportedTypes.any { type -> type.equals(mime, ignoreCase = true) } &&
                (!hardwareOnly || isHardwareDecoder(codecInfo))
        }
        .mapNotNull { codecInfo -> runCatching { codecInfo.getCapabilitiesForType(mime) }.getOrNull() }

// `isHardwareAccelerated` is a vendor claim that cannot be verified, and some TV SoC decoders
// never set it. The reliable negative is "software only" (the AOSP c2.android.* / OMX.google.*
// decoders), which drop frames on weak TV hardware; every other decoder counts as hardware.
private fun isHardwareDecoder(codecInfo: MediaCodecInfo): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        return codecInfo.isHardwareAccelerated || (codecInfo.isVendor && !codecInfo.isSoftwareOnly)
    }
    val name = codecInfo.name
    return !name.startsWith("OMX.google.", ignoreCase = true) &&
        !name.startsWith("c2.android.", ignoreCase = true) &&
        !name.contains("software", ignoreCase = true) &&
        !name.contains(".sw.", ignoreCase = true)
}

private fun CodecCapabilities.sustainsHd(): Boolean =
    runCatching { videoCapabilities?.areSizeAndRateSupported(PROBE_WIDTH, PROBE_HEIGHT, PROBE_FRAME_RATE) }.getOrNull() ?: false

private fun hasProfile(
    mime: String,
    profiles: Set<Int>,
): Boolean =
    decoders(mime, hardwareOnly = true).any { caps ->
        caps.sustainsHd() && caps.profileLevels.any { it.profile in profiles }
    }

// Decoders that expose no profile table at all still decode the base profile; only 8-bit is assumed.
private fun hasBaseDecoder(mime: String): Boolean =
    decoders(mime, hardwareOnly = true).any { caps -> caps.sustainsHd() }

// Audio decoders count in software too, so any decoder is a legitimate direct-play path.
private fun hasAnyDecoder(mime: String): Boolean = decoders(mime, hardwareOnly = false).isNotEmpty()

private fun detectVideoCodecs(): List<String> {
    val found = mutableListOf("h264")
    val hevc = MediaFormat.MIMETYPE_VIDEO_HEVC
    if (hasProfile(hevc, setOf(CodecProfileLevel.HEVCProfileMain)) || hasBaseDecoder(hevc)) found.add("h265")
    val main10 = setOf(CodecProfileLevel.HEVCProfileMain10, CodecProfileLevel.HEVCProfileMain10HDR10, CodecProfileLevel.HEVCProfileMain10HDR10Plus)
    if (hasProfile(hevc, main10)) found.add("h265-10bit")
    val vp9 = MediaFormat.MIMETYPE_VIDEO_VP9
    if (hasProfile(vp9, setOf(CodecProfileLevel.VP9Profile0)) || hasBaseDecoder(vp9)) found.add("vp9")
    if (hasProfile(vp9, setOf(CodecProfileLevel.VP9Profile2, CodecProfileLevel.VP9Profile2HDR, CodecProfileLevel.VP9Profile2HDR10Plus))) {
        found.add("vp9-10bit")
    }
    val av1Profiles = setOf(CodecProfileLevel.AV1ProfileMain8, CodecProfileLevel.AV1ProfileMain10)
    if (hasProfile(MediaFormat.MIMETYPE_VIDEO_AV1, av1Profiles)) found.add("av1")
    // VP8, MPEG-2 and MPEG-4 part 2 are deliberately not claimed: a decoder exists, but the server
    // delivers fMP4 HLS, which ExoPlayer does not play for them (verified on a MediaTek TV).
    return found
}

// Server key -> decoder MIME types that satisfy it. Audio decoders count in software too:
// ExoPlayer ships its own, and audio never stresses the CPU.
private val PROBED_AUDIO_CODECS = mapOf(
    "ac3" to listOf("audio/ac3"),
    "eac3" to listOf("audio/eac3"),
    "truehd" to listOf("audio/true-hd"),
    "dts" to listOf("audio/vnd.dts", "audio/vnd.dts.hd"),
    "alac" to listOf("audio/alac"),
)

// TVs without a Dolby/DTS licence still play these through the HDMI sink: Media3's audio sink
// switches to passthrough when the sink accepts the encoding, so that counts as support.
private val PASSTHROUGH_AUDIO_ENCODINGS = mapOf(
    "ac3" to listOf(AudioFormat.ENCODING_AC3),
    "eac3" to listOf(AudioFormat.ENCODING_E_AC3, AudioFormat.ENCODING_E_AC3_JOC),
    "truehd" to listOf(AudioFormat.ENCODING_DOLBY_TRUEHD),
    "dts" to listOf(AudioFormat.ENCODING_DTS, AudioFormat.ENCODING_DTS_HD),
)

private fun supportsPassthrough(encodings: List<Int>): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
    val attributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_MOVIE)
        .build()
    return encodings.any { encoding ->
        runCatching {
            val format = AudioFormat.Builder()
                .setEncoding(encoding)
                .setSampleRate(48_000)
                .setChannelMask(AudioFormat.CHANNEL_OUT_5POINT1)
                .build()
            AudioTrack.isDirectPlaybackSupported(format, attributes)
        }.getOrDefault(false)
    }
}

private fun detectAudioCodecs(): List<String> {
    // Present on every Android build / bundled with ExoPlayer; no probe needed.
    val found = mutableListOf("aac", "mp3", "opus", "flac", "pcm")
    PROBED_AUDIO_CODECS.forEach { (key, mimes) ->
        val passthrough = PASSTHROUGH_AUDIO_ENCODINGS[key]?.let(::supportsPassthrough) ?: false
        if (passthrough || mimes.any(::hasAnyDecoder)) found.add(key)
    }
    return found
}

// HDR passthrough needs both halves: a 10-bit HEVC decoder (checked on the JS side via
// "h265-10bit") and a display that actually lights HDR. SDR panels get tone-mapped output.
private fun detectHdrTransfers(context: Context?): List<String> {
    val types = runCatching { displayHdrTypes(context) }.getOrDefault(emptySet())
    val found = mutableListOf<String>()
    val hasHdr10 = Display.HdrCapabilities.HDR_TYPE_HDR10 in types || Display.HdrCapabilities.HDR_TYPE_HDR10_PLUS in types
    if (hasHdr10) found.add("smpte2084")
    if (Display.HdrCapabilities.HDR_TYPE_HLG in types) found.add("arib-std-b67")
    return found
}

@Suppress("DEPRECATION")
private fun displayHdrTypes(context: Context?): Set<Int> {
    val manager = context?.getSystemService(Context.DISPLAY_SERVICE) as? DisplayManager ?: return emptySet()
    val display = manager.getDisplay(Display.DEFAULT_DISPLAY) ?: return emptySet()
    val types = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
        display.mode.supportedHdrTypes
    } else {
        display.hdrCapabilities?.supportedHdrTypes
    }
    return types?.toSet() ?: emptySet()
}

// Plain-text dump of everything the probe decides from, so a device that misbehaves can be
// diagnosed (and the probe tuned) from the user's own report instead of guesses.
private fun buildReport(context: Context?): String {
    val lines = mutableListOf<String>()
    val soc = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) Build.SOC_MODEL else "n/a"
    lines.add("device=${Build.MANUFACTURER} ${Build.MODEL} (${Build.DEVICE}) android=${Build.VERSION.RELEASE} sdk=${Build.VERSION.SDK_INT} soc=$soc")
    lines.add("displayHdrTypes=${runCatching { displayHdrTypes(context) }.getOrDefault(emptySet())}")
    PASSTHROUGH_AUDIO_ENCODINGS.forEach { (key, encodings) -> lines.add("passthrough.$key=${supportsPassthrough(encodings)}") }
    allDecoders.forEach { info ->
        info.supportedTypes.filter { it.startsWith("video/") || it.startsWith("audio/") }.forEach { mime ->
            runCatching {
                val caps = info.getCapabilitiesForType(mime)
                val video = caps.videoCapabilities
                val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    "hw=${info.isHardwareAccelerated} sw=${info.isSoftwareOnly} vendor=${info.isVendor}"
                } else {
                    "hw=${isHardwareDecoder(info)}"
                }
                val sizes = video?.let {
                    " 1080p30=${it.areSizeAndRateSupported(1920, 1080, 30.0)} 2160p30=${it.areSizeAndRateSupported(3840, 2160, 30.0)}"
                }.orEmpty()
                val profiles = caps.profileLevels.joinToString(",") { "${it.profile}/${it.level}" }
                lines.add("$mime ${info.name} $flags$sizes profiles=[$profiles]")
            }
        }
    }
    return lines.joinToString("\n")
}
