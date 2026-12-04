Pod::Spec.new do |s|
  s.name           = 'FmTagger'
  s.version        = '1.0.0'
  s.summary        = 'On-device topic and name tagging with Apple Foundation Models'
  s.homepage       = 'https://github.com/yjn279/mitakke'
  s.license        = 'MIT'
  s.author         = 'yjn279'
  s.platforms      = { :ios => '16.4' }
  s.source         = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  # Weak link: the app still launches on iOS 16.4-25, where FoundationModels does not exist.
  s.weak_frameworks = 'FoundationModels'
  s.source_files   = '*.swift'
end
