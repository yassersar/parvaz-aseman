# پرواز آسمان — Sky Flight ✈️

یک بازی هواپیمایی ساده و شاد برای کودکان و نوجوانان (۴ تا ۱۵ سال).

با هواپیما پرواز کن، ستاره جمع کن و از پرنده‌ها دوری کن. بدون تبلیغ، بدون خرید درون‌برنامه‌ای، بدون اینترنت.

![آیکون بازی](www/icons/icon-512.png)

## بازی

- **کنترل:** انگشت را روی صفحه بکش. یا با کلیدهای جهت‌دار / WASD.
- **هدف:** ستاره و بادکنک بگیر، از پرنده‌ها دوری کن.
- **جان:** سه قلب. قلبِ شناور یک جان اضافه می‌کند.
- **امتیاز:** ستاره ۱، بادکنک ۳، قلب اضافه ۲.
- **سرعت:** بازی با بالا رفتن امتیاز سخت‌تر می‌شود.
- **رکورد:** بهترین امتیاز روی دستگاه ذخیره می‌شود.

## اجرای محلی

```bash
node tools/serve.js
```
سپس http://127.0.0.1:5173 را باز کن. هیچ نصب وابستگی لازم نیست.

## ساخت آیکون

```bash
node tools/make-icons.js
```
فایل‌ها: `resources/icon.png`، `resources/splash.png`، `www/icons/*.png`.
طرح آیکون با کد کشیده می‌شود، پس به ابزار گرافیکی نیاز نیست.

## ساخت اپ اندروید

```bash
npm install
npm run icons
npx cap add android
node tools/patch-android-signing.js
npx cap sync android
npx cap open android      # Android Studio
```

خروجی برای Google Play: فایل `AAB` با امضای نسخه انتشار.
راهنمای کامل: [docs/publish-play-fa.md](docs/publish-play-fa.md)

بیلد خودکار: گردش‌کار `.github/workflows/android-build.yml` (تب Actions > Android build).

## ساختار پروژه

```
www/           بازی (HTML، CSS، JS، آیکون‌ها، صفحه حریم خصوصی)
tools/         سرور محلی، ساخت آیکون، پچ امضای اندروید
docs/          متن فروشگاه، راهنمای انتشار
resources/     آیکون و اسپلش بزرگ برای Capacitor
```

## حریم خصوصی

بازی هیچ داده‌ای جمع نمی‌کند. متن کامل: [www/privacy.html](www/privacy.html)

## مجوز

MIT — [LICENSE](LICENSE)
