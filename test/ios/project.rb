require 'xcodeproj'
abort 'Use an empty working directory' if File.exist?('Journey.xcodeproj')
project = Xcodeproj::Project.new('Journey.xcodeproj')
runner = project.new_target(:ui_test_bundle, 'Journey', :ios, '16.0')
runner.add_file_references([project.main_group.new_file('MinuitJourney.swift')])
runner.build_configurations.each do |config|
  config.build_settings['PRODUCT_BUNDLE_IDENTIFIER'] = 'com.dducluzeaud.minuit.journey'
  config.build_settings['GENERATE_INFOPLIST_FILE'] = 'YES'
  config.build_settings['SWIFT_VERSION'] = '5.0'
  config.build_settings['TARGETED_DEVICE_FAMILY'] = '1'
  config.build_settings['SUPPORTED_PLATFORMS'] = 'iphonesimulator'
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(runner)
scheme.add_test_target(runner)
scheme.save_as(project.path, 'Journey', true)
