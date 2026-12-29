#!/bin/bash
# APK बनाता है। Ubuntu पैकेज: aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 default-jdk
# key/ फ़ोल्डर सँभालकर रखें: वही चाबी न हो तो ऐप का अपडेट पुराने ऐप के ऊपर इंस्टॉल नहीं होगा।
set -euo pipefail
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
bash cloud/build.sh
rm -rf build; mkdir -p build/classes key
javac -nowarn --release 8 -cp $JAR -d build/classes $(find app/src -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output=build/classes.dex build/classes
aapt package -f -M app/AndroidManifest.xml -S app/res -A app/assets -I $JAR \
  --min-sdk-version 24 --target-sdk-version 34 --version-code 2 --version-name 2.0 -F build/raw.apk
(cd build && aapt add raw.apk classes.dex)
zipalign -f 4 build/raw.apk build/aligned.apk
[ -f key/pass ] || (umask 077; openssl rand -hex 16 > key/pass)
[ -f key/release.jks ] || keytool -genkeypair -keystore key/release.jks -storepass "$(cat key/pass)" -alias khata \
  -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Photo Khata"
apksigner sign --ks key/release.jks --ks-pass file:key/pass --out photo-khata.apk build/aligned.apk
apksigner verify --verbose photo-khata.apk
