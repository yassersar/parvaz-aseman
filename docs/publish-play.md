# راهنمای انتشار بازی در Google Play

بازی با Capacitor به اپلیکیشن اندروید تبدیل می‌شود. خروجی نهایی یک فایل `AAB` است.

## پیش‌نیازها
1. حساب Google Play Console (پرداخت یک‌باره ۲۵ دلار).
2. Android Studio (نسخه Ladybug یا جدیدتر) و JDK 21.
3. Node.js 22 یا جدیدتر.

## گام ۱ — اجرای بازی روی کامپیوتر
```bash
node tools/serve.js
```
سپس نشانی http://127.0.0.1:5173 را باز کن. بازی باید بدون خطا اجرا شود.

## گام ۲ — ساخت پروژه اندروید
```bash
npm install
npm run icons          # ساخت آیکون و اسپلش
npx cap add android    # ساخت پوشه android
node tools/patch-android-signing.js   # افزودن تنظیم امضای نسخه انتشار
npx cap sync android
```

## گام ۳ — ساخت کلید امضا (یک بار برای همیشه)
کلید امضا را گم نکن. بدون آن نمی‌توانی بازی را به‌روزرسانی کنی.

```bash
keytool -genkey -v -keystore release.keystore -alias parvaz \
  -keyalg RSA -keysize 2048 -validity 10000
```
فایل `release.keystore` را بیرون از مخزن نگه دار. در `.gitignore` هست.

## گام ۴ — ساخت AAB
با Android Studio:
1. پوشه `android` را باز کن (`npx cap open android`).
2. منوی Build > Generate Signed Bundle / APK > Android App Bundle.
3. کلید `release.keystore` و رمزها را وارد کن.
4. مسیر خروجی: `android/app/release/app-release.aab`

یا از خط فرمان:
```bash
export KEYSTORE_PATH=/absolute/path/release.keystore
export KEYSTORE_PASSWORD=رمز-کلید
export KEY_ALIAS=parvaz
export KEY_PASSWORD=رمز-کلید
cd android && ./gradlew bundleRelease
```

## گام ۵ — بیلد خودکار با GitHub Actions
فایل `.github/workflows/android-build.yml` آماده است. در مخزن GitHub این Secretها را بساز (Settings > Secrets and variables > Actions):

| نام Secret | مقدار |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | خروجی `base64 -w0 release.keystore` |
| `ANDROID_KEYSTORE_PASSWORD` | رمز کلید |
| `ANDROID_KEY_ALIAS` | `parvaz` |
| `ANDROID_KEY_PASSWORD` | رمز کلید |

سپس از تب Actions گزینه «Android build» را اجرا کن (Run workflow). فایل امضاشده `sky-flight-release.aab` در بخش Artifacts آماده می‌شود.

اگر یک تگ مثل `v1.0.0` را push کنی، همان فایل AAB به GitHub Release هم پیوست می‌شود.
شماره نسخه (`versionCode`) خودکار از شماره اجرای workflow پر می‌شود، پس هر بیلد تازه نسخه بالاتر دارد.

اگر Secretها را نسازی، workflow فقط یک APK آزمایشی (debug) می‌سازد که برای Google Play قابل قبول نیست.

## گام ۶ — ساخت برنامه در Play Console
1. Play Console > Create app.
2. نام: Sky Flight — Plane Game
3. زبان پیش‌فرض: فارسی
4. نوع: Game، رایگان
5. اعلام‌نامه‌ها را پر کن:
   - App content > Privacy policy: نشانی صفحه حریم خصوصی
   - Content rating: پرسش‌نامه را طبق `docs/store-listing.md` پر کن
   - Target audience: 4 تا 15 سال
   - Data safety: بدون جمع‌آوری داده
   - Ads: بدون تبلیغ

## گام ۷ — بارگذاری و انتشار
1. Testing > Internal testing > Create new release.
2. فایل `app-release.aab` را بارگذاری کن.
3. یادداشت نسخه بنویس.
4. تست داخلی را اجرا کن.
5. بعد از تست: Production > Create release. برای حساب جدید، Google ممکن است تست بسته با ۱۲ تستر و ۱۴ روز بخواهد.

## نشانی حریم خصوصی
GitHub Pages را فعال کن:
1. Settings > Pages > Source: branch `main`، پوشه `/www`.
   (یا فایل `www/privacy.html` را روی هر هاست دیگری بگذار.)
2. نشانی می‌شود: `https://<username>.github.io/<repo>/privacy.html`
3. همین نشانی را در Play Console وارد کن.

## به‌روزرسانی بازی در آینده
1. کد `www/` را تغییر بده.
2. `npx cap sync android`
3. عدد `versionCode` و `versionName` را در `android/app/build.gradle` بالا ببر (در GitHub Actions خودکار است).
4. AAB جدید بساز و بارگذاری کن.

## بررسی پیش از انتشار
- [ ] بازی روی گوشی واقعی اجرا شد.
- [ ] چرخش صفحه، تماس تلفنی و بستن برنامه بازی را خراب نمی‌کند.
- [ ] آیکون و اسپلش درست نمایش داده می‌شوند.
- [ ] سیاست حریم خصوصی در اینترنت باز می‌شود.
- [ ] اسکرین‌شات‌ها از خود بازی گرفته شده‌اند.
- [ ] متن فروشگاه بدون غلط نگارشی است.
