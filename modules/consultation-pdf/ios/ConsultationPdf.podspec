Pod::Spec.new do |s|
  s.name = 'ConsultationPdf'
  s.version = '1.0.0'
  s.summary = 'Render and share the reviewed Minuit demonstration on iOS.'
  s.homepage = 'https://github.com/d-ducluzeaud/sleepreport'
  s.author = 'SleepReport'
  s.license = { :type => 'Proprietary' }
  s.source = { :git => s.homepage + '.git' }
  s.platform = :ios, '16.4'
  s.static_framework = true
  s.swift_version = '5.9'
  s.source_files = '*.swift'
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
