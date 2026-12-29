# claude-code-project

## फ़ोटो खाता

फ़ोटोग्राफ़रों को काम देने और उनका पेमेंट (UPI, कैश) दर्ज करने का ऐप। मालिक अपने iPhone या Android से काम और पेमेंट डालता है; हर फ़ोटोग्राफ़र लॉगिन कोड से सिर्फ़ अपना काम और पेमेंट देखता है।

- `app/`: Android ऐप और दोनों रूपों की साझा स्क्रीनें (`app/assets/`)
- `ios/`: iPhone वाला वेब रूप
- `cloud/`: लॉगिन और ऑनलाइन डेटा (Firebase), सर्वर के नियम `cloud/firestore.rules`
- `bash build.sh`: `photo-khata.apk` बनाता है (ज़रूरी पैकेज फ़ाइल में लिखे हैं)
- `bash build-ios.sh`: iPhone वाला रूप `docs/` में बनाता है
- जाँच: `node tests/flow.js`, और `build-ios.sh` के बाद `node tests/ios.js`
- ऑनलाइन जाँच (Java 25 और firebase-tools चाहिए): `npx firebase emulators:exec --project demo-khata "node tests/online.js"`

### ऑनलाइन चालू करना

1. [Firebase](https://console.firebase.google.com) में प्रोजेक्ट बनाएँ।
2. Authentication में Email/Password चालू करें और Users में मालिक का खाता बनाएँ।
3. Firestore Database बनाएँ और Rules में `cloud/firestore.rules` का पूरा पाठ डालकर Publish करें।
4. Project settings में Web app जोड़ें और उसका `firebaseConfig` (JSON रूप में) `cloud/config.json` में डालें। ये मान गुप्त नहीं हैं, सुरक्षा नियमों से होती है। पासवर्ड या service account की फ़ाइल यहाँ कभी न डालें।
5. GitHub में Settings, Pages, Source में **GitHub Actions** चुनें। iPhone वाला रूप अपने-आप वेब पते पर आ जाएगा।

`cloud/config.json` ख़ाली (`{}`) हो तो ऐप बिना लॉगिन, सिर्फ़ फ़ोन में सेव होकर चलता है।

APK पर हस्ताक्षर करने की चाबी `key/` में रहती है और इस repository में नहीं है। अपडेट के लिए वही पुरानी चाबी चाहिए।
