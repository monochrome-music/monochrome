# Monochrome Music - Samsung Tizen TV packaging

This folder contains only the Tizen packaging configuration and tooling. The
website itself is unchanged and is built by the project's existing Vite setup.

```
tizen/
  config.xml              Samsung Tizen TV web application manifest
  icon.png                512x512 application icon
  tv-navigation.js        D-pad / remote-control compatibility layer
  scripts/
    build-tizen.mjs       stage the production build as dist/tizen-wgt
    package-tizen.mjs     sign and package release/tizen/MonochromeMusic.wgt
    install-tizen.mjs     install the WGT on a connected device
    launch-tizen.mjs      launch the installed application
    test-tizen.mjs        install + launch + runtime log capture
    debug-server.mjs      host side of the Tizen debug bridge
    debug-cmd.mjs         evaluate JS in the running app (debug builds)
  tests/
    interaction-suite.js  repeatable in-app interaction test suite
```

## Prerequisites

- Tizen Studio with the **Samsung TV** extension (the SDK is detected at
  `C:\tizen-studio` on Windows; set `TIZEN_STUDIO` elsewhere).
- A Samsung certificate profile (`tizen security-profiles list`).
- A Tizen TV in developer mode, or the Samsung TV emulator.

## Commands

| Command | Purpose |
| --- | --- |
| `bun run build:tizen` / `npm run build:tizen` | Run the existing Vite build and stage it in `dist/tizen-wgt/`. |
| `bun run package:tizen` / `npm run package:tizen` | Sign and package `release/tizen/MonochromeMusic.wgt`. |
| `bun run install:tizen` | Install the WGT on the first connected device. |
| `bun run launch:tizen` | Launch Monochrome Music on the device. |
| `bun run test:tizen` | Install, launch and capture runtime logs. |
| `bun run build:tizen:debug` | Staging build with the debug bridge injected. |
| `bun run debug:serve` | Start the host side of the debug bridge. |
| `bun run debug:cmd "<js>"` | Evaluate JS in the running debug build. |

The Tizen-specific scripts require Node.js (Tizen Studio itself requires Java).

## Signing

The active certificate profile is used automatically:

```sh
tizen security-profiles list
tizen package -t wgt -s YOUR_PROFILE -- dist/tizen-wgt
```

To create a certificate (Samsung account required for a TV distributor
certificate):

```sh
tizen certificate -a Monochrome -p <password> -f monochrome -n "Monochrome" -e you@example.com
tizen security-profiles add -n tizen-tv -a <author.p12> -p <password>
```

Pass `--profile <name>` to `package:tizen` to use a profile other than the
active one. The script never creates a fake certificate and never reports an
unsigned package as signed.

## Debug bridge

`build:tizen:debug` injects the debug bridge and marks the staged `index.html`.
`package:tizen` refuses to sign such a build unless `--allow-debug` is passed,
so a diagnostic WGT cannot be released by accident.

The bridge authenticates every request with a shared token, read from
`TIZEN_DEBUG_TOKEN` or `dist/tizen-debug.token` (`debug:serve` creates the file
when needed). Browser origins are restricted to `TIZEN_DEBUG_ORIGINS`
(default `null`, the `file://` app origin); CORS is not used as access control.

## Installing on a Samsung TV

1. On the TV: Apps → type `12345` → Developer mode On → set Host PC IP →
   restart the TV.
2. Connect: `sdb connect <tv-ip>:26101` (Developer Mode must be enabled).
3. `bun run install:tizen`, then `bun run launch:tizen`.

The WGT is architecture-independent, so the same package runs on the x86_64
emulator and the ARM-based TV.

## Emulator

The installed Samsung TV 10.0 emulator image is `t-1220-1` (1920x1080):

```sh
C:\tizen-studio\tools\emulator\bin\em-cli.bat launch -n t-1220-1
sdb devices
```

## Runtime notes

- The Tizen web runtime serves the application from `file:///index.html`, so
  service workers / PWA installation are unavailable. The app continues to run.
- `config.xml` allows external network access because the app uses its existing
  HTTPS APIs and stream endpoints redirect to dynamic CDN hosts.
- Music streaming requires a playback session from Monochrome's Turnstile
  challenge. The challenge page currently returns its result only to Tauri
  parent origins, so streaming is blocked in a Tizen `file://` application.
  This is an external backend integration issue, not a Tizen audio issue.
- Physical-TV verification (Samsung UA55U8500HULXL) has not been performed;
  all runtime results in this repository are from the TV emulator.
