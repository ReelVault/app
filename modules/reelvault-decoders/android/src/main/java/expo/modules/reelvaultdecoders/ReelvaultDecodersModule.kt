package expo.modules.reelvaultdecoders

import android.media.MediaCodecInfo.CodecProfileLevel
import android.media.MediaCodecInfo.CodecCapabilities
import android.media.MediaCodecList
import android.media.MediaFormat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Level 4.0 main tier (1080p); anything below cannot play ordinary HD HEVC.
private const val HEVC_MIN_LEVEL = 0x10

class ReelvaultDecodersModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("ReelvaultDecoders")

        Function("videoCodecs") { detectVideoCodecs() }
        Function("audioCodecs") { detectAudioCodecs() }
    }
}

private val HEVC_MAIN10_UNSTABLE_DECODERS = setOf("OMX.MS.HEVC.Decoder", "OMX.MS.HEVC.Decoder.secure")

private fun decoders(mime: String, excluded: Set<String> = emptySet()): List<CodecCapabilities> =
    runCatching {
        MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
            .filter { !it.isEncoder && it.name !in excluded && it.supportedTypes.any { type -> type.equals(mime, ignoreCase = true) } }
            .map { it.getCapabilitiesForType(mime) }
    }.getOrDefault(emptyList())

private fun hasProfile(mime: String, profiles: Set<Int>, minLevel: Int, excluded: Set<String> = emptySet()): Boolean =
    decoders(mime, excluded).any { caps ->
        caps.profileLevels.any { it.profile in profiles && it.level >= minLevel }
    }

private fun hasDecoder(mime: String): Boolean = decoders(mime).isNotEmpty()

private fun detectVideoCodecs(): List<String> {
    val found = mutableListOf("h264")
    val hevc = MediaFormat.MIMETYPE_VIDEO_HEVC
    if (hasProfile(hevc, setOf(CodecProfileLevel.HEVCProfileMain), HEVC_MIN_LEVEL)) found.add("h265")
    val main10 = setOf(CodecProfileLevel.HEVCProfileMain10, CodecProfileLevel.HEVCProfileMain10HDR10)
    if (hasProfile(hevc, main10, HEVC_MIN_LEVEL, HEVC_MAIN10_UNSTABLE_DECODERS)) {
        found.add("h265-10bit")
    }
    val vp9 = MediaFormat.MIMETYPE_VIDEO_VP9
    if (hasProfile(vp9, setOf(CodecProfileLevel.VP9Profile0), 0)) found.add("vp9")
    if (hasProfile(vp9, setOf(CodecProfileLevel.VP9Profile2, CodecProfileLevel.VP9Profile2HDR), 0)) found.add("vp9-10bit")
    if (hasProfile(MediaFormat.MIMETYPE_VIDEO_AV1, setOf(CodecProfileLevel.AV1ProfileMain8, CodecProfileLevel.AV1ProfileMain10), 0)) {
        found.add("av1")
    }
    return found
}

private fun detectAudioCodecs(): List<String> {
    // Always available through the platform / ExoPlayer's own software decoders.
    val found = mutableListOf("aac", "mp3", "opus", "flac", "pcm")
    if (hasDecoder("audio/ac3")) found.add("ac3")
    if (hasDecoder("audio/eac3")) found.add("eac3")
    if (hasDecoder("audio/vnd.dts") || hasDecoder("audio/vnd.dts.hd")) found.add("dts")
    if (hasDecoder("audio/alac")) found.add("alac")
    return found
}
