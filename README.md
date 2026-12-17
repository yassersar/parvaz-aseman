# Sky Flight 3D ✈️

A 3D airplane game for children and teenagers (ages 5 to 20).

Fly, shoot the targets that come at you, and land to refill fuel and repair the plane.
No ads, no in-app purchases, no internet.

![Game icon](www/icons/icon-512.png)

## The game

- **3D world:** a sunset sky over a blue sea, green islands and a runway island.
- **Your plane:** an A-10 Thunderbolt II style attack jet, with a big gun and two engines.
- **One finger flies:** drag one finger to move the plane.
- **One finger shoots:** hold the **FIRE** button with a second finger, or tap the screen.
- **Targets come at you:** enemy jets fly toward your fighter jet. Shoot them for points.
- **Fuel:** fuel goes down while you fly. When it is empty the plane lands by itself.
- **Land and take off:** press **LAND** to land on the runway. Press **TAKE OFF** to fly again.
- **Repairs:** on the ground, fuel and health go back to 100%.
- **Health:** a drone that hits the plane takes health away. At 0 the plane crashes.
- **Record:** the best score is saved on the device.

Keyboard (desktop): arrows or WASD to fly, Space to shoot, P or Esc to pause.

## Run it locally

```bash
node tools/serve.js
```

Open http://127.0.0.1:5173. No dependency install is needed.

The 3D renderer is three.js, kept in `www/vendor/three.module.min.js` (MIT license).
The game loads it from the device, so it also works without internet.

## Build the icons

```bash
node tools/make-icons.js
```

Output: `resources/icon.png`, `resources/splash.png`, `www/icons/*.png`.

## Google Play file (AAB)

The Google Play file is a signed **`.aab`**. Two ways to build it:

1. **GitHub Actions (no computer setup):** add the four signing secrets
   (see [docs/publish-play.md](docs/publish-play.md)), then run the workflow
   `.github/workflows/android-build.yml` (Actions tab > Android build).
   The signed `sky-flight-release.aab` is in the run artifacts.
   Push a tag like `v1.0.0` and the AAB is also attached to the GitHub release.
2. **On your computer:** `npm install`, then `npx cap add android`,
   `node tools/patch-android-signing.js`, `npx cap sync android`, and
   `cd android && ./gradlew bundleRelease`.

Without the signing secrets, the workflow builds a debug APK for testing.
Full guide (in Persian): [docs/publish-play.md](docs/publish-play.md)

## Project layout

```
www/           the 3D game (HTML, CSS, JS, three.js, icons, privacy page)
tools/         local server, icon builder, Android signing patch
docs/          store listing text and publishing guide
resources/     large icon and splash for Capacitor
```

## Privacy

The game collects no data. Full text: [www/privacy.html](www/privacy.html)

## License

MIT — [LICENSE](LICENSE)
