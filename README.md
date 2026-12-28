# claude-code-project

## फ़ोटो खाता

फ़ोटोग्राफ़रों को काम देने और उनका पेमेंट (UPI, कैश) दर्ज करने का ऐप। डेटा सिर्फ़ फ़ोन में रहता है।

- `app/`: Android ऐप और दोनों रूपों की साझा स्क्रीनें (`app/assets/`)
- `ios/`: iPhone वाला वेब रूप
- `bash build.sh`: `photo-khata.apk` बनाता है (ज़रूरी पैकेज फ़ाइल में लिखे हैं)
- `bash build-ios.sh`: iPhone वाला रूप `docs/` में बनाता है
- जाँच: `node tests/flow.js`, और `build-ios.sh` के बाद `node tests/ios.js`

APK पर हस्ताक्षर करने की चाबी `key/` में रहती है और इस repository में नहीं है। अपडेट के लिए वही पुरानी चाबी चाहिए।
