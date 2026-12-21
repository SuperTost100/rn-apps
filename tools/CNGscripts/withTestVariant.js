/* eslint-disable */
// Tost's private test build of the students app, generated when
// APP_VARIANT=test. It installs next to the official app, is called
// "Students test" and has its own icon and splash mark, a white open book
// on navy, because the licence does not allow the university's name and
// logo on modified versions. tools/scripts/build-test-android.sh and
// build-test-ios.sh set APP_VARIANT and build it.
//
// Environment, read at prebuild time:
//   BUILD_NO      the test build number, 1 to 99 (default 1)
//   TEST_VERSION  the official version the build is based on (1.9.5)
//
// The build number follows the official scheme, so 1.9.5 test 3 is 1090503
// on both platforms and each test build installs over the previous one.
//
// Firebase: google-services.json already has a client for
// it.polito.students.dev. GoogleService-Info.plist names it.polito.students,
// which Firebase only warns about on iOS, and the iOS test build has no push
// capability anyway.
const {
  withAppBuildGradle,
  withPlugins,
  withXcodeProject,
} = require('expo/config-plugins');

const TAG = 'withTestVariant';
const NAVY = '#002B49';

const IOS_BUNDLE_ID = 'com.supertost100.studentstest';
const ANDROID_PACKAGE = 'it.polito.students.dev';
const APPLE_TEAM_ID = 'T7U74299G3';

// Paths are relative to students/, like the rest of app.config.js
const ICON = './assets/test/icon.png';
const ADAPTIVE_ICON_FOREGROUND = './assets/test/adaptive-icon-foreground.png';

// Options for expo-splash-screen. app.config.js passes these instead of the
// official ones, because that plugin reads its options when it is applied
const splashScreen = {
  image: './assets/test/splash-logo.png',
  backgroundColor: NAVY,
  imageWidth: 130,
};

const readVersion = () => {
  const version = process.env.TEST_VERSION || '1.9.5';
  const build = process.env.BUILD_NO || '1';

  const parts = version.match(/^(\d{1,2})\.(\d{1,2})\.(\d{1,2})$/);
  if (!parts) {
    throw new Error(`[${TAG}] TEST_VERSION must look like 1.9.5`);
  }
  if (!/^\d{1,2}$/.test(build) || Number(build) < 1) {
    throw new Error(`[${TAG}] BUILD_NO must be a number from 1 to 99`);
  }

  const [, major, minor, patch] = parts.map(Number);
  return {
    version,
    buildNumber: major * 1000000 + minor * 10000 + patch * 100 + Number(build),
  };
};

// Release builds embed the native libraries of every ABI. The build script
// passes ABIS as -PreactNativeArchitectures, and only those are packaged
const ABI_FILTERS = `        // ${TAG}: package only the ABIs the test build is built for
        ndk {
            abiFilters(*((findProperty('reactNativeArchitectures') ?: 'arm64-v8a,x86_64').split(',')*.trim()))
        }`;

const withAbiFilters = config =>
  withAppBuildGradle(config, config => {
    const gradle = config.modResults.contents;
    if (gradle.includes(`// ${TAG}:`)) {
      return config;
    }
    const anchor = /^(\s*)defaultConfig \{\n/m;
    if (!anchor.test(gradle)) {
      throw new Error(
        `[${TAG}] No defaultConfig block in android/app/build.gradle`,
      );
    }
    config.modResults.contents = gradle.replace(
      anchor,
      match => `${match}${ABI_FILTERS}\n`,
    );
    return config;
  });

// No source maps or debug symbols go to Sentry. Both Sentry build phases
// read SENTRY_DISABLE_AUTO_UPLOAD, and build settings reach them as
// environment variables
const withoutSentryUpload = config =>
  withXcodeProject(config, config => {
    const project = config.modResults;
    const { buildConfigurationList } = project.getFirstTarget().firstTarget;
    const configurations = project
      .pbxXCConfigurationList()
      [buildConfigurationList].buildConfigurations.map(({ value }) => value);

    for (const id of configurations) {
      project.pbxXCBuildConfigurationSection()[
        id
      ].buildSettings.SENTRY_DISABLE_AUTO_UPLOAD = 'true';
    }
    return config;
  });

const withTestVariant = config => {
  const { version, buildNumber } = readVersion();

  config.name = 'Students test';
  config.version = version;
  config.icon = ICON;

  const ios = (config.ios ??= {});
  ios.bundleIdentifier = IOS_BUNDLE_ID;
  ios.appleTeamId = APPLE_TEAM_ID;
  ios.buildNumber = String(buildNumber);
  ios.icon = ICON;
  // Signed by a personal team without the push capability
  ios.entitlements = {};
  ios.infoPlist = {
    ...ios.infoPlist,
    CFBundleName: config.name,
    UIBackgroundModes: (ios.infoPlist?.UIBackgroundModes ?? []).filter(
      mode => mode !== 'remote-notification',
    ),
  };

  const android = (config.android ??= {});
  android.package = ANDROID_PACKAGE;
  android.versionCode = buildNumber;
  android.adaptiveIcon = {
    foregroundImage: ADAPTIVE_ICON_FOREGROUND,
    monochromeImage: ADAPTIVE_ICON_FOREGROUND,
    backgroundColor: NAVY,
  };

  return withPlugins(config, [withAbiFilters, withoutSentryUpload]);
};

module.exports = withTestVariant;
module.exports.splashScreen = splashScreen;
