/* eslint-disable */
const { CodeGenerator, withPodfile } = require('expo/config-plugins');

const TAG = 'withPodsDeploymentTarget';

// Xcode 27 builds nothing below iOS 15. Some pods, and the resource bundle
// targets React Native's own post_install step does not reach, still
// declare 8.0 to 14.0: raise every Pod target to the app's target.
const RAISE_TARGETS = `    app_target = podfile_properties['ios.deploymentTarget'] || '15.1'
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |build_config|
        current = build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if current && Gem::Version.new(current) < Gem::Version.new(app_target)
          build_config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = app_target
        end
      end
    end`;

const addToPostInstall = podfile => {
  const src = CodeGenerator.removeGeneratedContents(podfile, TAG) ?? podfile;
  const lines = src.split('\n');

  const start = lines.findIndex(line =>
    /^\s*post_install do \|installer\|\s*$/.test(line),
  );
  if (start < 0) {
    throw new Error(
      `[${TAG}] No "post_install do |installer|" block in the Podfile: the Expo template changed, update this plugin`,
    );
  }

  // The block ends at the first `end` indented like its `post_install`
  const indent = lines[start].match(/^\s*/)[0];
  const end = lines.findIndex(
    (line, index) => index > start && line === `${indent}end`,
  );
  if (end < 0) {
    throw new Error(
      `[${TAG}] Could not find the end of the Podfile's post_install block`,
    );
  }

  lines.splice(
    end,
    0,
    CodeGenerator.createGeneratedHeaderComment(RAISE_TARGETS, TAG, '#'),
    RAISE_TARGETS,
    `# @generated end ${TAG}`,
  );
  return lines.join('\n');
};

module.exports = config =>
  withPodfile(config, config => {
    config.modResults.contents = addToPostInstall(config.modResults.contents);
    return config;
  });
