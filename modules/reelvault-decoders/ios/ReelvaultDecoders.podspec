require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name           = 'ReelvaultDecoders'
  s.version        = package['version']
  s.summary        = 'Reports which codecs and HDR transfers this device renders natively'
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'ReelVault'
  s.homepage       = 'https://reelvault.org'
  s.platforms      = { :ios => '15.1', :tvos => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.{h,m,swift}'
end
