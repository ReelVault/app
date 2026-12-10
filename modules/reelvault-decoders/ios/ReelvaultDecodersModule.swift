import AVFoundation
import AudioToolbox
import ExpoModulesCore
import UIKit
import VideoToolbox

public class ReelvaultDecodersModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ReelvaultDecoders")

    Function("videoCodecs") { detectVideoCodecs() }
    Function("audioCodecs") { detectAudioCodecs() }
    Function("hdrTransfers") { detectHdrTransfers() }
    Function("report") { buildReport() }
  }
}

// AVPlayer only direct-plays what VideoToolbox decodes in hardware; a missing decoder means
// the server transcodes instead of the player showing a black frame.
private func detectVideoCodecs() -> [String] {
  var found = ["h264"]
  if VTIsHardwareDecodeSupported(kCMVideoCodecType_HEVC) {
    // Every Apple HEVC hardware decoder handles Main10 as well.
    found.append(contentsOf: ["h265", "h265-10bit"])
  }
  if VTIsHardwareDecodeSupported(kCMVideoCodecType_VP9) {
    found.append(contentsOf: ["vp9", "vp9-10bit"])
  }
  if #available(iOS 16.0, tvOS 16.0, *), VTIsHardwareDecodeSupported(kCMVideoCodecType_AV1) {
    found.append("av1")
  }
  return found
}

private let decodableAudioFormats: [(AudioFormatID, String)] = [
  (kAudioFormatMPEG4AAC, "aac"),
  (kAudioFormatMPEGLayer3, "mp3"),
  (kAudioFormatOpus, "opus"),
  (kAudioFormatAC3, "ac3"),
  (kAudioFormatEnhancedAC3, "eac3"),
  (kAudioFormatFLAC, "flac"),
  (kAudioFormatAppleLossless, "alac"),
  (kAudioFormatLinearPCM, "pcm"),
]

private func detectAudioCodecs() -> [String] {
  var size: UInt32 = 0
  var found = ["aac", "mp3"]
  guard AudioFormatGetPropertyInfo(kAudioFormatProperty_DecodeFormatIDs, 0, nil, &size) == noErr else {
    return found
  }
  var ids = [AudioFormatID](repeating: 0, count: Int(size) / MemoryLayout<AudioFormatID>.size)
  guard AudioFormatGetProperty(kAudioFormatProperty_DecodeFormatIDs, 0, nil, &size, &ids) == noErr else {
    return found
  }
  let decodable = Set(ids)
  for (formatId, key) in decodableAudioFormats where decodable.contains(formatId) && !found.contains(key) {
    found.append(key)
  }
  return found
}

// `eligibleForHDRPlayback` is true only when the connected display really renders HDR.
private func detectHdrTransfers() -> [String] {
  guard #available(iOS 14.0, tvOS 14.0, *), AVPlayer.eligibleForHDRPlayback else { return [] }
  return ["smpte2084", "arib-std-b67"]
}

private func buildReport() -> String {
  [
    "device=\(UIDevice.current.model) os=\(UIDevice.current.systemVersion)",
    "video=\(detectVideoCodecs())",
    "audio=\(detectAudioCodecs())",
    "hdr=\(detectHdrTransfers())",
  ].joined(separator: "\n")
}
