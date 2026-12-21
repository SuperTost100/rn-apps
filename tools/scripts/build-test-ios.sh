#!/usr/bin/env bash
# Builds a private iPhone test build of the students app: the test variant
# (tools/CNGscripts/withTestVariant.js), which installs next to the official
# app as com.supertost100.studentstest, is called "Students test", has its
# own icon and splash mark and has no push notifications. The JS code of the
# redesign recognises the identifier, so the build says in the app that it
# is unofficial, never offers an update and sends nothing to Sentry.
#
# Usage, from anywhere in the repo, on a Mac with Xcode and CocoaPods:
#   BUILD_NO=2 tools/scripts/build-test-ios.sh
#
# Settings, all optional except BUILD_NO:
#   BUILD_NO       the test build number, 1 to 99; raise it for each new build
#   TEST_VERSION   the official version the build is based on (1.9.5)
#   ENV_FILE       the env file read at bundle time, relative to students/
#                  (.env.test). Without API_BASE_PATH in it the app talks to
#                  the real server, https://app.didattica.polito.it/api.
#                  The local .env is not read.
#   DEVICE_ID      an iPhone paired with this Mac (xcrun devicectl list
#                  devices): the build is installed on it at the end
#   EXPORT_METHOD  the export method for the .ipa: debugging (the default,
#                  development signing) or release-testing (ad hoc, needs a
#                  paid team)
#
# The script regenerates students/ios with
# `APP_VARIANT=test expo prebuild --clean`, which deletes the folder first
# and runs pod install, then archives the Release configuration and exports
# it. The archive and the .ipa land in students/build/test/, outside the
# generated folder, so the next build does not delete them.
#
# Signing: automatic, with the development team the test variant sets.
# -allowProvisioningUpdates lets xcodebuild create the profile and register
# the iPhone named in DEVICE_ID.
set -euo pipefail

: "${BUILD_NO:?Set BUILD_NO, the test build number (1 to 99)}"
TEST_VERSION="${TEST_VERSION:-1.9.5}"
ENV_FILE="${ENV_FILE:-.env.test}"
DEVICE_ID="${DEVICE_ID:-}"
EXPORT_METHOD="${EXPORT_METHOD:-debugging}"
TEAM_ID=T7U74299G3

if ! [[ "$BUILD_NO" =~ ^[0-9]{1,2}$ ]] || ((10#$BUILD_NO < 1)); then
  echo "BUILD_NO must be a number from 1 to 99" >&2
  exit 1
fi
BUILD_NO=$((10#$BUILD_NO))
if ! [[ "$TEST_VERSION" =~ ^([0-9]{1,2})\.([0-9]{1,2})\.([0-9]{1,2})$ ]]; then
  echo "TEST_VERSION must look like 1.9.5" >&2
  exit 1
fi
# The official scheme: 1.9.5 test 3 is 1090503, as on Android
BUILD_NUMBER=$(printf '%d%02d%02d%02d' "${BASH_REMATCH[1]}" \
  "${BASH_REMATCH[2]}" "${BASH_REMATCH[3]}" "$BUILD_NO")

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
STUDENTS="$ROOT/students"
IOS="$STUDENTS/ios"
OUT="$STUDENTS/build/test"
NAME="students-test-$TEST_VERSION-$BUILD_NO"
ARCHIVE="$OUT/$NAME.xcarchive"
EXPORT="$OUT/$NAME"

if [[ -f "$STUDENTS/$ENV_FILE" ]]; then
  API_LINE="$(grep -E '^API_BASE_PATH=.+' "$STUDENTS/$ENV_FILE" || true)"
else
  echo "No $ENV_FILE in students/: building with the defaults"
  API_LINE=""
fi
EXPECTED_API="${API_LINE#API_BASE_PATH=}"
echo "API: ${EXPECTED_API:-the real server (client default)}"

# Only the env file decides: values in the shell would override it. Mapbox
# no longer needs a download token, so prebuild does not need it either
unset API_BASE_PATH MAPBOX_TOKEN
# Expo's CLI loads .env into the environment by itself, where the babel
# plugin would find it again
export EXPO_NO_DOTENV=1
export ENV_FILE
export APP_VARIANT=test
export TEST_VERSION
export BUILD_NO
export SENTRY_DISABLE_AUTO_UPLOAD=true
export CI=true
# Metro caches transformed files, with the env values inlined, in TMPDIR:
# a fresh one makes sure the bundle reads the env file again
TMPDIR="$(mktemp -d)"
export TMPDIR
trap 'rm -rf "$TMPDIR"' EXIT

cd "$STUDENTS"
npx expo prebuild --clean --platform ios

# The project is named after the app: Studentstest
WORKSPACE="$(find "$IOS" -maxdepth 1 -name '*.xcworkspace' | head -n 1)"
if [[ -z "$WORKSPACE" ]]; then
  echo "No workspace in students/ios: did pod install run?" >&2
  exit 1
fi
SCHEME="$(basename "$WORKSPACE" .xcworkspace)"

rm -rf "$ARCHIVE" "$EXPORT"
mkdir -p "$OUT"

cd "$IOS"
xcodebuild archive \
  -workspace "$WORKSPACE" \
  -scheme "$SCHEME" \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE" \
  -allowProvisioningUpdates \
  ${DEVICE_ID:+-allowProvisioningDeviceRegistration} \
  MARKETING_VERSION="$TEST_VERSION" \
  CURRENT_PROJECT_VERSION="$BUILD_NUMBER"

APP="$(find "$ARCHIVE/Products/Applications" -maxdepth 1 -name '*.app' | head -n 1)"
BUNDLE="$APP/main.jsbundle"
if [[ -n "$EXPECTED_API" ]] && ! grep -aq "$EXPECTED_API" "$BUNDLE"; then
  echo "The bundle does not contain $EXPECTED_API: it is stale" >&2
  exit 1
fi
# A real-server build must not carry the address from the local .env
LOCAL_API="$(sed -n 's/^API_BASE_PATH=//p' "$STUDENTS/.env" 2>/dev/null || true)"
if [[ -z "$EXPECTED_API" && -n "$LOCAL_API" ]] && grep -aq "$LOCAL_API" "$BUNDLE"; then
  echo "The bundle contains $LOCAL_API from students/.env" >&2
  exit 1
fi

EXPORT_OPTIONS="$TMPDIR/ExportOptions.plist"
cat >"$EXPORT_OPTIONS" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>$EXPORT_METHOD</string>
  <key>teamID</key>
  <string>$TEAM_ID</string>
  <key>signingStyle</key>
  <string>automatic</string>
</dict>
</plist>
EOF
xcodebuild -exportArchive \
  -archivePath "$ARCHIVE" \
  -exportPath "$EXPORT" \
  -exportOptionsPlist "$EXPORT_OPTIONS" \
  -allowProvisioningUpdates

echo
echo "Archived $ARCHIVE"
echo "Exported $(find "$EXPORT" -name '*.ipa' | head -n 1)"
echo "Version: $TEST_VERSION ($BUILD_NUMBER)"
codesign -dv "$APP" 2>&1 | grep -E '^(Identifier|TeamIdentifier)='

if [[ -n "$DEVICE_ID" ]]; then
  xcrun devicectl device install app --device "$DEVICE_ID" "$APP"
fi
