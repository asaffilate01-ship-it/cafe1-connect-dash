require 'xcodeproj'
project=Xcodeproj::Project.new('Device.xcodeproj')
host=project.new_target(:application,'Host',:ios,'16.4')
test=project.new_target(:ui_test_bundle,'OrderTests',:ios,'16.4')
File.write("Host.swift","import SwiftUI\n@main struct Shell: App { var body: some Scene { WindowGroup { Text(\"Cafe test\") } } }")
[host,test].each do |target|
 target.build_configurations.each do |config|
   settings=config.build_settings
   settings['GENERATE_INFOPLIST_FILE']='YES'
   settings['PRODUCT_BUNDLE_IDENTIFIER']='uk.co.cafe1stalbans.qa.'+target.name
   settings['SWIFT_VERSION']='5.0'
   settings['TEST_TARGET_NAME']='Host' if target==test
 end
 target.source_build_phase.add_file_reference(project.main_group.new_file(target.name+'.swift'))
end
test.add_dependency(host)
project.save
scheme=Xcodeproj::XCScheme.new
scheme.add_build_target(host)
scheme.add_test_target(test)
scheme.set_launch_target(host)
scheme.save_as(project.path,'Device')
