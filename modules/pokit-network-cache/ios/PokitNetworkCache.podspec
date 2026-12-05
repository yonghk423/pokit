Pod::Spec.new do |s|
  s.name = 'PokitNetworkCache'
  s.version = '1.0.0'
  s.summary = 'Measure and clear cached HTTP responses'
  s.license = { :type => 'MIT' }
  s.author = 'Daylight'
  s.homepage = 'https://www.pokitstory.com'
  s.platform = :ios, '16.4'
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '*.swift'
  s.swift_version = '5.9'
end
