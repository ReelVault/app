package expo.modules.reelvaultdecoders

import android.media.MediaCodecInfo
import android.media.MediaCodecInfo.CodecCapabilities
import android.media.MediaCodecInfo.CodecProfileLevel
import android.media.MediaCodecList
import android.media.MediaFormat
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Level 4.0 main tier (1080p); anything below cannot play ordinary HD HEVC.
private const val HEVC_MIN_LEVEL = 0x10

// Level 4 (1080p); lower VP9/AV1 levels advertise decoders that drop frames at HD.
private const val VP9_MIN_LEVEL = CodecProfileLevel.VP9Level4
private const val AV1_MIN_LEVEL = CodecProfileLevel.AV1Level4

class ReelvaultDecodersModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("ReelvaultDecoders")

        Function("videoCodecs") { detectVideoCodecs() }
        Function("audioCodecs") { detectAudioCodecs() }
    }
}

private val HEVC_MAIN10_UNSTABLE_DECODERS = setOf("OMX.MS.HEVC.Decoder", "OMX.MS.HEVC.Decoder.secure")

private fun decoders(
    mime: String,
    excluded: Set<String> = emptySet(),
    hardwareOnly: Boolean = true,
): List<CodecCapabilities> =
    runCatching {
        MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
            .filter { codecInfo ->
                !codecInfo.isEncoder &&
                    codecInfo.name !in excluded &&
                    codecInfo.supportedTypes.any { type -> type.equals(mime, ignoreCase = true) } &&
                    (!hardwareOnly || isHardwareDecoder(codecInfo))
            }
            .mapNotNull { codecInfo -> runCatching { codecInfo.getCapabilitiesForType(mime) }.getOrNull() }
    }.getOrDefault(emptyList())

// Software video decoders (c2.android.*, OMX.google.*) report the codec but drop
// frames on weak TV hardware, so only hardware decoders count for direct play.
private fun isHardwareDecoder(codecInfo: MediaCodecInfo): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) return codecInfo.isHardwareAccelerated
    val name = codecInfo.name
    return !name.startsWith("OMX.google.", ignoreCase = true) &&
        !name.startsWith("c2.android.", ignoreCase = true) &&
        !name.contains("software", ignoreCase = true) &&
        !name.contains(".sw.", ignoreCase = true)
}

private fun hasProfile(
    mime: String,
    profiles: Set<Int>,
    minLevel: Int,
    excluded: Set<String> = emptySet(),
    hardwareOnly: Boolean = true,
): Boolean =
    decoders(mime, excluded, hardwareOnly).any { caps ->
        caps.profileLevels.any { it.profile in profiles && it.level >= minLevel }
    }

// Audio keeps software decoders: ExoPlayer's software audio decoders are legitimate.
private fun hasDecoder(mime: String, hardwareOnly: Boolean = false): Boolean =
    decoders(mime, hardwareOnly = hardwareOnly).isNotEmpty()

private fun detectVideoCodecs(): List<String> {
    val found = mutableListOf("h264")
    val hevc = MediaFormat.MIMETYPE_VIDEO_HEVC
    if (hasProfile(hevc, setOf(CodecProfileLevel.HEVCProfileMain), HEVC_MIN_LEVEL)) found.add("h265")
    val main10 = setOf(CodecProfileLevel.HEVCProfileMain10, CodecProfileLevel.HEVCProfileMain10HDR10)
    if (hasProfile(hevc, main10, HEVC_MIN_LEVEL, HEVC_MAIN10_UNSTABLE_DECODERS)) {
        found.add("h265-10bit")
    }
    val vp9 = MediaFormat.MIMETYPE_VIDEO_VP9
    if (hasProfile(vp9, setOf(CodecProfileLevel.VP9Profile0), VP9_MIN_LEVEL)) found.add("vp9")
    if (hasProfile(vp9, setOf(CodecProfileLevel.VP9Profile2, CodecProfileLevel.VP9Profile2HDR), VP9_MIN_LEVEL)) {
        found.add("vp9-10bit")
    }
    if (hasProfile(MediaFormat.MIMETYPE_VIDEO_AV1, setOf(CodecProfileLevel.AV1ProfileMain8, CodecProfileLevel.AV1ProfileMain10), AV1_MIN_LEVEL)) {
        found.add("av1")
    }
    return found
}

private fun detectAudioCodecs(): List<String> {
    // Always available through the platform / ExoPlayer's own software decoders.
    val found = mutableListOf("aac", "mp3", "opus", "flac", "pcm")
    if (hasDecoder("audio/ac3", hardwareOnly = false)) found.add("ac3")
    if (hasDecoder("audio/eac3", hardwareOnly = false)) found.add("eac3")
    if (hasDecoder("audio/vnd.dts", hardwareOnly = false) || hasDecoder("audio/vnd.dts.hd", hardwareOnly = false)) {
        found.add("dts")
    }
    if (hasDecoder("audio/alac", hardwareOnly = false)) found.add("alac")
    return found
}
