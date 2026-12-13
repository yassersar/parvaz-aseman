# Sky Flight ✈️

A simple, cheerful airplane game for children and teenagers (ages 4 to 15).

Fly your plane, collect stars and stay away from the birds. No ads, no in-app purchases, no internet.

![Game icon](www/icons/icon-512.png)

## The game

- **Control:** drag your finger on the screen. Or use the arrow keys / WASD.
- **Goal:** collect stars and balloons. Stay away from birds.
- **Lives:** three hearts. A floating heart gives one life back.
- **Points:** star = 1, balloon = 3, extra heart = 2.
- **Speed:** the game gets harder as your score grows.
- **Record:** the best score is saved on the device.

## Run it locally

```bash
node tools/serve.js
```
Then open http://127.0.0.1:5173. No dependency install is needed.

## Build the icons

```bash
node tools/make-icons.js
```
Output: `resources/icon.png`, `resources/splash.png`, `www/icons/*.png`.
The icon artwork is drawn by code, so you need no graphic tool.

## Build the Android app

```bash
npm install
npm run icons
npx cap add android
node tools/patch-android-signing.js
npx cap sync android
npx cap open android      # Android Studio
```

The Google Play output is a signed release `AAB` (Android App Bundle).
Full guide: [docs/publish-play.md](docs/publish-play.md) (in Persian)

Automatic build: the workflow `.github/workflows/android-build.yml` (Actions tab > Android build).

## Project layout

```
www/           the game (HTML, CSS, JS, icons, privacy page)
tools/         local server, icon builder, Android signing patch
docs/          store listing text and publishing guide
resources/     large icon and splash for Capacitor
```

## Privacy

The game collects no data. Full text: [www/privacy.html](www/privacy.html)

## License

MIT — [LICENSE](LICENSE)
