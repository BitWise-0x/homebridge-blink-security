<span align="center">

<h1>
  <a href="https://github.com/BitWise-0x/homebridge-blink-security">
    <img align="center" src="https://raw.githubusercontent.com/BitWise-0x/homebridge-blink-security/main/homebridge-ui/public/banner.svg?v=2" />
  </a>
  <br />
  Homebridge Blink Security
</h1>

[![verified-by-homebridge](https://img.shields.io/badge/homebridge-verified-blueviolet?color=%23491F59&style=for-the-badge&logoColor=%23FFFFFF&logo=homebridge)](https://github.com/homebridge/homebridge/wiki/Verified-Plugins)

[![npm version](https://img.shields.io/npm/v/@jackietreeh0rn/homebridge-blink-security?color=purple&logo=npm&label=&cacheSeconds=300)](https://www.npmjs.com/package/@jackietreeh0rn/homebridge-blink-security)
[![npm downloads](https://img.shields.io/npm/dw/@jackietreeh0rn/homebridge-blink-security?color=purple&logo=npm&label=&cacheSeconds=300)](https://www.npmjs.com/package/@jackietreeh0rn/homebridge-blink-security)
[![GitHub Stars](https://img.shields.io/github/stars/BitWise-0x/homebridge-blink-security?color=cyan&logo=github&cacheSeconds=300)](https://github.com/BitWise-0x/homebridge-blink-security)
[![GitHub Last Commit](https://img.shields.io/github/last-commit/BitWise-0x/homebridge-blink-security?color=cyan&logo=github&cacheSeconds=300)](https://github.com/BitWise-0x/homebridge-blink-security)
[![GitHub pull requests](https://img.shields.io/github/issues-pr/BitWise-0x/homebridge-blink-security?cacheSeconds=300)](https://github.com/BitWise-0x/homebridge-blink-security/pulls)
[![GitHub issues](https://img.shields.io/github/issues/BitWise-0x/homebridge-blink-security?cacheSeconds=300)](https://github.com/BitWise-0x/homebridge-blink-security/issues)
[![FOSSA Status](https://app.fossa.com/api/projects/custom%2B56237%2Fgithub.com%2FBitWise-0x%2Fhomebridge-blink-security.svg?type=shield&issueType=license)](https://app.fossa.com/projects/custom%2B56237%2Fgithub.com%2FBitWise-0x%2Fhomebridge-blink-security?ref=badge_shield&issueType=license)

<!-- [![FOSSA Status](https://app.fossa.com/api/projects/git%2Bgithub.com%2FBitWise-0x%2Fhomebridge-blink-security.svg?type=shield&issueType=security)](https://app.fossa.com/projects/git%2Bgithub.com%2FBitWise-0x%2Fhomebridge-blink-security?ref=badge_shield&issueType=security) -->
<br>
The most comprehensive <a href="https://homebridge.io">Homebridge</a> plugin for <a href="https://blinkforhome.com">Amazon Blink</a> cameras, doorbells, and sirens. Brings your Blink devices into <a href="https://www.apple.com/ios/home/">Apple Home</a> with live view, motion detection, snapshots, and arm/disarm.

</span>
<br><br>
<p align="center">
  <img src="https://raw.githubusercontent.com/BitWise-0x/homebridge-blink-security/main/homebridge-ui/public/homebridge-status.webp?v=5" width="900" alt="Homebridge status page with the HomeKit pairing code and Blink Security log lines streaming" />
</p>

---

## Supported Devices

<div align="center">

| Device                                                                   | Model Type                                 | Capabilities                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 📷 Blink Outdoor / Indoor / Outdoor 2K+ / Outdoor 4                      | `default`, `catalina`, `sonoran`, `sedona` | <ul><li>Live view (IMMI) + audio</li><li>Motion sensor</li><li>Snapshots</li><li>Temperature</li><li>Battery level</li><li>Night vision</li><li>Clip recording</li><li>Privacy mode</li><li>Motion enable/disable</li></ul>           |
| 📷 Blink XT / XT2                                                        | `white`, `xt`, `xt2`                       | <ul><li>Live view (RTSP or WebRTC) + audio</li><li>Motion sensor</li><li>Snapshots</li><li>Temperature</li><li>Battery level</li><li>Night vision</li><li>Clip recording</li><li>Privacy mode</li><li>Motion enable/disable</li></ul> |
| 📸 Blink Mini                                                            | `owl`                                      | <ul><li>Live view (IMMI) + audio</li><li>Motion sensor</li><li>Snapshots</li><li>Clip recording</li><li>Privacy mode</li><li>Motion enable/disable</li></ul>                                                                          |
| 📸 Blink Mini 2                                                          | `hawk`                                     | <ul><li>Live view (IMMI) + audio</li><li>Motion sensor</li><li>Snapshots</li><li>Clip recording</li><li>Privacy mode</li><li>Motion enable/disable</li></ul>                                                                          |
| 📸 Blink Mini 2K+                                                        | `chickadee`                                | <ul><li>Live view (IMMI) + audio</li><li>Motion sensor</li><li>Snapshots</li><li>Clip recording</li><li>Privacy mode</li><li>Motion enable/disable</li></ul>                                                                          |
| 🔦 Blink Wired Floodlight                                                | `superior`                                 | <ul><li>Live view (IMMI) + audio</li><li>Motion sensor</li><li>Snapshots</li><li>Clip recording</li><li>Privacy mode</li><li>Motion enable/disable</li></ul>                                                                          |
| 🚪 Blink Video Doorbell / Battery Doorbell 2K+ / Video Doorbell Wired 2K | `lotus`, `tulip`, `orchid`, `freesia`      | <ul><li>Live view (IMMI) + audio</li><li>Motion sensor</li><li>Snapshots</li><li>Doorbell press notification</li><li>Clip recording</li><li>Privacy mode</li><li>Motion enable/disable</li></ul>                                      |
| 🚨 Blink Siren                                                           | siren                                      | <ul><li>On/off switch: on sounds the siren for 30 seconds, off stops it; the switch does not show whether it is sounding</li></ul>                                                                                                    |

</div>

> **Newer models work automatically.** Model types are listed for reference
> only. The plugin routes each device by how the Blink account reports it,
> not by its model string, so hardware released after this table is
> supported without a plugin update, unless Blink lists it in a new device
> group, which the log reports. A type the plugin does not know yet is
> named in the startup log. Live view of the Blink Mini Pan-Tilt 2K+ (`dunlin`) uses
> WebRTC and is experimental; Blink refuses new snapshots and motion settings
> for this camera. If a device is missing or does not
> stream, open a camera request with a debug log.

---

## Architecture

```mermaid
graph TD
    Home["🏠 Apple Home"]

    subgraph hb["Homebridge"]
        platform["<b>BlinkSecurityPlatform</b><br>DynamicPlatformPlugin"]
        acc_sec["<b>SecuritySystem</b><br>arm / disarm per network"]
        acc_cam["<b>Camera</b><br>live view · snapshots<br>motion · battery · temp"]
        acc_door["<b>Doorbell</b><br>press notification<br>+ camera features"]
        acc_siren["<b>Siren</b><br>on / off"]

        subgraph pipe["Streaming Pipeline"]
            delegate["<b>CameraDelegate</b><br>stream lifecycle"]
            immi_proxy["<b>ImmiTunnel</b><br>MPEG-TS over TLS"]
            rtsp_proxy["<b>RtspToH264Proxy</b><br>RTSP de-frame → MPEG-TS"]
            webrtc["<b>WebRtcStream</b><br>RTP over DTLS-SRTP"]
            ffmpeg["<b>FFmpeg</b><br>H.264 + AAC-ELD → SRTP"]
        end
    end

    subgraph cloud["Blink Cloud"]
        auth["<b>OAuth 2.0 + PKCE</b><br>+ 2FA PIN · session persist"]
        api["<b>Blink REST API</b><br>immedia-semi.com"]
        immi_srv["<b>IMMI Server</b><br>TLS"]
        rtsp_srv["<b>RTSP Server</b><br>TLS :443"]
        rtc_srv["<b>WebRTC Signalling</b><br>WebSocket over TLS"]
        push_srv["<b>Blink Push</b><br>Firebase Cloud Messaging"]
    end

    Home <-->|"HomeKit"| acc_sec
    Home <-->|"HomeKit"| acc_cam
    Home <-->|"HomeKit"| acc_door
    Home <-->|"HomeKit"| acc_siren

    platform --> acc_sec & acc_cam & acc_door & acc_siren
    platform -->|"polling<br>status · motion · thumbs"| api
    platform -->|"token refresh"| auth
    push_srv -->|"press · motion<br>(optional)"| platform
    auth --> api

    acc_cam & acc_door --> delegate
    delegate -->|"Mini / Doorbell /<br>Outdoor / Indoor"| immi_proxy
    delegate -->|"XT / XT2"| rtsp_proxy
    delegate -->|"Mini Pan-Tilt 2K+, some XT / XT2"| webrtc
    immi_proxy -->|"TLS"| immi_srv
    rtsp_proxy -->|"TLS"| rtsp_srv
    webrtc -->|"TLS"| rtc_srv
    immi_proxy & rtsp_proxy -->|"MPEG-TS"| ffmpeg
    webrtc -->|"RTP"| ffmpeg
    ffmpeg -->|"SRTP"| Home
    classDef default fill:#fdbe45,stroke:#a96a19,stroke-width:2px,color:#0c0f0e
    classDef quiet fill:#1b221f,stroke:#2e3733,stroke-width:2px,color:#e7ece8
    linkStyle default stroke:#fdbe45,stroke-width:2px
    class Home,ffmpeg,auth,api,immi_srv,rtsp_srv,rtc_srv,push_srv quiet
    style hb fill:transparent,stroke:#a96a19,stroke-width:1px,stroke-dasharray:5 4,color:#a96a19
    style cloud fill:transparent,stroke:#a96a19,stroke-width:1px,stroke-dasharray:5 4,color:#a96a19
    style pipe fill:transparent,stroke:#a96a19,stroke-width:1px,stroke-dasharray:5 4,color:#a96a19
```

---

## Features

- **Live view**: IMMI, RTSP and WebRTC streaming via ffmpeg with automatic keepalive (H.264 video, AAC-ELD audio). Optional re-encode of IMMI and WebRTC video with frequent keyframes for streams that stall in the Home app (`liveview-transcode`). A live view ends after 5 minutes
- **Security system**: Arm/disarm per network, with optional manual arm switch and opt-in alarm triggering on motion (`enable-alarm-triggering`)
- **Multi-network**: Supports multiple sync modules, each with independent arm/disarm
- **Motion detection**: Motion events surfaced to HomeKit by polling the Blink cloud (configurable interval) while the system is armed; the sensor stays triggered for up to 90 seconds after the event. Detection trails the Blink app's own notification by roughly the clip upload time plus one poll cycle, or arrives within seconds from Blink's push notifications with `enable-push-notifications`
- **Local storage motion**: Motion notifications without a Blink subscription. Accounts with no cloud storage use clips saved to the Sync Module's USB drive instead (`local-storage-motion`)
- **Motion enable/disable**: Per-camera switch to turn motion detection on or off
- **Snapshots**: Thumbnail refresh while the Home app is requesting snapshots, at most once per `camera-thumbnail-refresh-seconds` for each camera with motion detection enabled (armed or disarmed), with caching and retry. Offline and low-battery cameras are skipped, and refreshes wait while a live view is open
- **Battery**: Battery level and low-battery alerts (Outdoor/Indoor and XT/XT2 models)
- **Temperature**: Ambient temperature sensor (Outdoor/Indoor and XT/XT2 models)
- **Doorbell press**: Doorbell button presses raised as HomeKit doorbell events, so HomePods chime and the Home app notifies. Found by cloud polling, like motion, or within a second or two from Blink's push notifications with `enable-push-notifications`, which also works without a Blink subscription
- **Privacy mode**: Per-camera switch that hides the camera's thumbnail in the Home app. Live view still works, and the switch turns off when Homebridge restarts
- **Night vision**: IR illuminator toggle (Outdoor/Indoor and XT/XT2 models)
- **Clip recording**: Trigger a clip recording via momentary switch
- **Live View clip saving**: `lv-save` saves or suppresses Live View clips on every network
- **One-way audio**: Listen-in on IMMI, RTSP and WebRTC cameras transcoded to AAC-ELD for HomeKit. Cameras with no microphone fall back to video-only automatically
- **OAuth 2.0 + PKCE**: Token refresh and persistent sessions across restarts
- **2FA**: One-time PIN verification for Blink's two-factor auth
- **Live view recovery**: Reconnects a live view that drops, ends before video arrives, or gets no video from Blink, and logs Blink's reason when it refuses one
- **Snapshot fallback**: Streams the last thumbnail when live view is unavailable, refused, or in a format the plugin cannot play
- **Stale accessory cleanup**: Removes devices no longer on your Blink account
- **HomeKit-safe names**: Cleans names HomeKit rejects and drops a doubled "Blink" prefix, also on devices renamed in the Blink app. Names set in the Home app are kept
- **Backoff**: Retries network and DNS errors, pauses requests while Blink rate-limits, and waits out a 60-minute sign-in lockout

---

## Installation

Requires Node.js 22.12.0+, 24.0.0+, or 26.0.0+ and Homebridge 1.8.0+ or 2.0.0+.

[Install Homebridge](https://github.com/homebridge/homebridge/wiki), add it to [Apple Home](https://github.com/homebridge/homebridge/blob/latest/README.md#adding-homebridge-to-ios), then install and configure Homebridge Blink Security.

### Recommended

1. Open the [Homebridge UI](https://github.com/homebridge/homebridge/wiki/Install-Homebridge-on-macOS#complete-login-to-the-homebridge-ui).

2. Open the Plugins tab, search for `homebridge-blink-security`, and install the plugin.

3. Configure your Blink credentials through the settings panel.

<p align="center">
  <img src="https://raw.githubusercontent.com/BitWise-0x/homebridge-blink-security/main/homebridge-ui/public/screenshot1.png?v=4" width="400" alt="Blink Security plugin settings in the Homebridge UI" />
</p>

<p align="center">
  <img src="https://raw.githubusercontent.com/BitWise-0x/homebridge-blink-security/main/homebridge-ui/public/screenshot3.png?v=3" alt="Homebridge log showing doorbell presses delivered by push" />
</p>

### Manual

1. Install the plugin using NPM:

   ```sh
   npm i -g @jackietreeh0rn/homebridge-blink-security
   ```

2. Configure the BlinkSecurity platform in `~/.homebridge/config.json` as shown in [`config.example.json`](./config.example.json).

3. Start Homebridge:

   ```sh
   homebridge -D
   ```

---

## 2FA Setup

Blink requires two-factor authentication on first login:

1. Configure your `username` and `password` and restart Homebridge
2. Blink will send a verification code to your email/phone
3. Add the code to the `pin` field in config and restart Homebridge
4. After successful verification, remove the `pin` field; the session is persisted

---

## Push Notifications

Doorbell presses and camera motion normally reach HomeKit through cloud polling, after the clip uploads, and presses not at all without a Blink subscription. With `enable-push-notifications: true` the plugin receives Blink's push notifications, the channel the Blink app uses, so a press rings in HomeKit within a second or two, with or without a subscription, and motion reaches HomeKit as soon as Blink reports it.

### Sign-in

Blink sends these pushes only to clients of its Android app, so the plugin signs in a second Blink session once, through Blink's own page:

1. Turn on **Push Notifications** and restart. The log prints a Blink sign-in link (repeated every 5 minutes until you sign in).
2. Open the link on a computer that does not have the Blink app installed. Sign in and enter the code Blink sends by SMS or email.
3. You land on a page titled "Unsupported Browser". That is the end of the sign-in. Copy the full address from the address bar; it starts with `https://applinks.blink.com/signin/callback?code=`.
4. Paste it into **Push sign-in callback** right away and save. Blink's codes expire within minutes. No restart is needed: the log shows `Blink push: signed in` and `Blink push notifications connected` within a few seconds. The field can be cleared afterwards.

> **Blink app installed on this computer?** The app, on a phone or a Mac, takes over the redirect and the address never shows. Use another computer, or open the browser's developer tools on the Network tab before signing in: the response that ends the sign-in carries the same address in its `redirect_uri` field.

### How it works

The plugin never sees your password for this session. It registers a Firebase Cloud Messaging token with the Blink app's public Firebase project and asks Blink to deliver the session's notifications to it. The account gets one more signed-in client, named "Homebridge Blink Security"; your phone keeps its own notifications.

Push covers doorbell presses and camera motion. For motion pushes as motion starts, turn on **Early Notification** in the camera's motion settings in the Blink app, where the camera offers it. Motion from a push follows the same arming rules as polled motion. Arm state, battery and thumbnails still come from polling, so polling keeps running. A press or motion seen both ways notifies once.

> **Unofficial protocol.** It was worked out by [ha-blink-live-events](https://github.com/CoreyHayward/ha-blink-live-events) and [ha-blink-instant-events](https://github.com/rohanjariwala03/ha-blink-instant-events). A Blink app update can break it; polling keeps working either way.

> **Blink limits third-party access.** Blink's [terms](https://blinkforhome.com/terms-of-service) prohibit reverse engineering and allow suspending accounts whose use differs from normal use. Blink has temporarily disabled accounts that polled too often and locked sign-ins for 60 minutes after repeated logins. The plugin backs off when Blink rate-limits it, waits out a sign-in lockout instead of retrying in a loop, and turns push off if Blink stops accepting it. Lowering `blink-status-polling-seconds` below the default raises the risk.

### Turning it off

Set `enable-push-notifications: false` and restart. The plugin signs the push client out of the Blink account and deletes its saved session. If Blink refuses the sign-out, the log says so; remove the client from the Blink app's account settings.

---

## Configuration

| Property                           | Type    | Default            | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------------------------- | ------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                             | string  | `"Blink Security"` | Platform name shown in the Homebridge log                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `username`                         | string  | _required_         | Blink account email                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `password`                         | string  | _required_         | Blink account password                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `pin`                              | string  |                    | 2FA verification code (only needed once)                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `hide-alarm`                       | boolean | `false`            | Hide the Security System control. The accessory is removed only when `hide-manual-arm-switch` is also on                                                                                                                                                                                                                                                                                                                                                       |
| `enable-alarm-triggering`          | boolean | `false`            | Report the SecuritySystem as triggered when a camera detects motion while armed. Off by default: the triggered alert outranks per-camera motion notifications in HomeKit, so leaving it off keeps notifications camera-specific (tapping opens that camera's stream). Doorbell motion does not trigger it, and nothing does in the first 60 seconds after arming                                                                                               |
| `hide-manual-arm-switch`           | boolean | `false`            | Hide the manual arm/disarm switch                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `hide-temperature-sensor`          | boolean | `false`            | Hide temperature sensors on cameras                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `hide-enabled-switch`              | boolean | `false`            | Hide motion enabled/disabled switch                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `hide-privacy-switch`              | boolean | `false`            | Hide privacy mode switch                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `hide-cameras`                     | boolean | `false`            | Removes cameras from HomeKit. Rooms, automations, scenes, and custom names will not be restored if toggled back off                                                                                                                                                                                                                                                                                                                                            |
| `hide-doorbells`                   | boolean | `false`            | Removes doorbells from HomeKit and stops looking for them. Rooms, automations, scenes, and custom names will not be restored if toggled back off                                                                                                                                                                                                                                                                                                               |
| `enable-liveview`                  | boolean | `true`             | Enable live view streaming                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `enable-audio`                     | boolean | `false`            | Enable one-way audio in Live View. Also requires Audio Streaming in the Blink app under Device Settings → Privacy                                                                                                                                                                                                                                                                                                                                              |
| `liveview-transcode`               | boolean | `false`            | Re-encode IMMI and WebRTC Live View video with a keyframe every 2 seconds at the resolution and bitrate HomeKit negotiated, instead of passing the camera's H.264 through. Fixes a Live View that spins after packet loss and quality changes that have no effect, at the cost of CPU on the Homebridge host (about half a core per stream on a Raspberry Pi)                                                                                                  |
| `audio-filter`                     | string  | `""`               | Optional ffmpeg audio filtergraph for Live View audio, passed verbatim to `-af` (e.g. `volume=2.0,alimiter=limit=0.95` to double volume without clipping). Blank leaves audio unprocessed. Requires `enable-audio`                                                                                                                                                                                                                                             |
| `stream-address`                   | string  | `""`               | Advanced. Local IPv4 address HomeKit should use as the camera address for Live View. Blank picks the interface on the same subnet as the Home controller (useful on Docker/VM or multi-interface hosts). Ignored with a warning if the address is not on this host                                                                                                                                                                                             |
| `lv-save`                          | boolean | `false`            | Save Live View clips to Blink cloud. Applied to every network at startup: `false` turns off "Save all Live Views" on the Blink account                                                                                                                                                                                                                                                                                                                         |
| `disable-thumbnail-refresh`        | boolean | `false`            | Disable scheduled thumbnail refresh (a thumbnail is still refreshed after a live view ends)                                                                                                                                                                                                                                                                                                                                                                    |
| `blink-status-polling-seconds`     | integer | `10`               | Seconds between Blink system refreshes (range 1-300). Default 10. Lower values may trigger Blink rate-limiting; higher values reduce API load but delay arm/disarm state updates, which also wait for `camera-status-polling-seconds`                                                                                                                                                                                                                          |
| `camera-thumbnail-refresh-seconds` | integer | `3600`             | Minimum seconds between Blink cloud thumbnail refreshes per camera (HomeKit polls and is served cached thumbnails between refreshes). Applies to cameras with motion detection enabled, armed or disarmed. `0` disables scheduled refresh                                                                                                                                                                                                                      |
| `camera-status-polling-seconds`    | integer | `20`               | Camera and arm/disarm status polling interval in seconds. Effective cadence rounds up to the next `blink-status-polling-seconds` tick                                                                                                                                                                                                                                                                                                                          |
| `camera-motion-polling-seconds`    | integer | `15`               | Motion detection polling interval in seconds. Effectively capped at `blink-status-polling-seconds`; a longer value would only add notification latency without reducing API load                                                                                                                                                                                                                                                                               |
| `local-storage-motion`             | string  | `"auto"`           | Detect motion from Sync Module local (USB) storage clips on accounts without cloud clip storage. `"auto"` engages only while the cloud media list holds no clips or Blink refuses it; `"always"` / `"never"` force it on or off. Local clips are checked every ~20s, clips already on the drive at startup are never replayed as motion, and doorbell button presses are reported as motion on this path (Blink's local manifest does not distinguish presses) |
| `enable-push-notifications`        | boolean | `false`            | Receive Blink push notifications so doorbell presses and camera motion reach HomeKit within seconds, presses also on accounts without a Blink subscription. Registers this plugin as a notification client on the Blink account (see [Push Notifications](#push-notifications))                                                                                                                                                                                |
| `push-sign-in-callback`            | string  |                    | Only for the one-time push sign-in: the address of the page Blink lands on after signing in through the link in the log. Picked up on save; can be cleared once the log says signed in                                                                                                                                                                                                                                                                         |
| `logging`                          | string  |                    | `"quiet"` suppresses routine lines (startup and discovery, live view start, reconfigure and stop, doorbell presses, sirens, thumbnail refresh, clip recording, sleep). `"verbose"` or `"debug"` for extended logging                                                                                                                                                                                                                                           |

---

## Development

<details>
<summary>Building, testing and releasing</summary>

### Prerequisites

- Node.js 22.22.1+, 24.0.0+, or 26.0.0+
- npm 11+
- Homebridge 1.8.0+ or 2.0.0+

FFmpeg is bundled via the [`ffmpeg-for-homebridge`](https://github.com/homebridge/ffmpeg-for-homebridge) dependency. No separate install is needed, and it ships with `libfdk_aac` enabled for AAC-ELD audio.

### Setup

```sh
npm install
npm run build
npm link
```

### Watch Mode

Automatically recompiles and restarts Homebridge on source changes:

```sh
npm run watch
```

This runs a local Homebridge instance in debug mode with the config at `./test/hbConfig/config.json`. Create that file first, with your Blink username and password in its platform block. Output goes to `./test/hbConfig/homebridge.log`. The setup script uses BSD `sed`, so it runs on macOS. Stop any other Homebridge instances first to avoid port conflicts. The watch behavior can be adjusted in [`nodemon.json`](./nodemon.json).

### Linting & Formatting

```sh
npm run lint        # check for lint errors
npm run lint:fix    # auto-fix lint errors
npm run prettier    # check formatting
npm run format      # auto-fix formatting
```

### Tests

```sh
npm test               # run the test suite
npm run test:watch     # rerun on changes
npm run test:coverage  # coverage report
```

Commits must follow [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/#summary), checked by [commitlint](https://commitlint.js.org/) in a [husky](https://typicode.github.io/husky/) commit-msg hook. The pre-commit hook runs lint-staged, a type check and the test suite.

</details>

---

## Troubleshooting

### No Audio in Live View

One-way audio is supported on IMMI cameras (Mini, Mini 2, Mini 2K+, Outdoor/Indoor, Doorbell, Wired Floodlight), on XT / XT2 cameras over RTSP or WebRTC, and on the Mini Pan-Tilt 2K+ over WebRTC. A camera with no microphone, or with Audio Streaming disabled in the Blink app, streams video only.

Audio is opt-in. To enable it:

1. Set `enable-audio: true` in plugin config
2. Open the Blink app → Device Settings → Privacy → enable Audio Streaming for each camera
3. Restart the child bridge

> **Why audio is off by default.** If Audio Streaming is disabled in the Blink app, the camera sends malformed audio metadata that stalls the stream until the plugin restarts it without audio.

### Live View shows "Not responding"

If Live View spins and eventually shows "Not responding" in the Home app, check the audio settings: with audio enabled in plugin config and Audio Streaming disabled in the Blink app for that camera, Live View restarts without audio, which delays the picture. Either enable Audio Streaming in the Blink app, or set `enable-audio: false` in plugin config.

On a host with more than one network (Docker under a VM, a NAT address plus a bridged LAN address), Live View can also fail because HomeKit is given an address it cannot reach. The plugin picks the interface on the Home controller's subnet automatically. If that still picks the wrong one, set `stream-address` to the host's LAN IPv4 address.

If Live View starts but shows a spinner after a few seconds, or looks the same whatever quality the Home app asks for, the camera's own keyframe interval is too long for HomeKit to recover from a lost packet. Set `liveview-transcode: true` to re-encode the stream with frequent keyframes; it costs CPU on the Homebridge host.

### No HomeKit notifications at all

Motion is reported only while the system is armed.

Notification preferences live in iOS, not in the plugin, and they are per accessory and default to off for new accessories. To enable them for each camera:

1. Open the Home app and long-press the camera
2. Tap the settings (gear) icon
3. Tap **Status and Notifications**
4. Turn on **Activity Notifications**
5. Check the **Time** and **People** conditions underneath; "only when I'm not home" is a common silent default that drops every notification while you are home

Arm/disarm alerts have their own toggle: repeat the same steps on the security system tile.

> **These settings reset on new accessories.** They reset whenever HomeKit sees an accessory as new: re-pairing the bridge, removing and re-adding a device, or migrating from another Blink plugin all create new accessories with notifications off, even though the Home app shows the same names. If notifications stop after one of those events, re-enable them.

### HomeKit notifications arrive later than the Blink app

The Blink app is notified by Blink's push service the moment a camera starts recording. The plugin discovers motion by polling the cloud media list, and a clip only appears there after it has finished recording and uploading. In practice HomeKit notifications land roughly 5 to 20 seconds behind the Blink app. Lowering `blink-status-polling-seconds` shaves a few seconds at the cost of more API requests; the upload time cannot be avoided. Doorbell presses and motion avoid the delay with `enable-push-notifications` (see [Push Notifications](#push-notifications)).

### No motion notifications without a Blink subscription

Accounts without a cloud storage plan have an empty cloud media list, so cloud polling finds nothing to report. Put a USB drive in the Sync Module and enable Local Storage in the Blink app; the plugin then detects motion from the sync module's local storage manifest instead. The startup log shows what the plugin sees, e.g. `Local storage: compatible=true, enabled=true, status=active` (hidden with `logging: "quiet"`). The `local-storage-motion` option controls the fallback; the default `auto` engages it only while the cloud media list holds no clips or Blink refuses it. Motion from [push notifications](#push-notifications) does not depend on the cloud media list either.

### Doorbell does not ring without a Blink subscription

Polling finds presses in the cloud clip list, which stays empty without a subscription. Turn on [push notifications](#push-notifications).

### Push sign-in opens the Blink app

The Blink app, on a phone or a Mac, claims Blink's sign-in redirect. Sign in on a computer without the app, or follow the developer tools step in [Push Notifications](#push-notifications).

### Push sign-in says the code expired

Blink's codes last only minutes. Paste the address into **Push sign-in callback** right after copying it, and use the newest link in the log: a failed attempt prints a fresh one.

### Doorbell stops ringing with push notifications on

Look for `Blink push notifications connected` after the last start. If the log shows the sign-in prompt again, Blink ended the push session (a password change does this): sign in again. If it shows `unavailable, retrying`, the plugin reconnects on its own. Presses found by polling still ring in the meantime on accounts with a subscription.

### Live View refused by Blink

The log shows `LiveView refused by Blink:` or `LiveView request failed:` with Blink's reason, and the Home app shows the last thumbnail. Check that the camera is online in the Blink app. A stream that cannot be opened logs `LiveView: could not open` with the reason.

### Log says `switching to WebRTC`

Blink moved the camera to a WebRTC relay. Live views show a snapshot until the relay session named in the log line ends (usually 5 minutes), then stream over WebRTC.

### Log says a device type is not in the known list

The device works; the plugin routes it by its Blink group, not its type. The line names the new type so it can be added to the list. Report it with a debug log.

### Motion notifications point at the Security System instead of the camera

That is `enable-alarm-triggering`: when on, motion while armed reports the Security System as triggered, and HomeKit treats that alert as more urgent than the per-camera motion notifications. Leave it off (the default) for camera-specific notifications that open that camera's stream when tapped. Per-camera notifications also require Activity Notifications to be enabled for each camera in the Home app, and motion only fires while the system is armed.

### A removed device is still in HomeKit

The plugin only removes an accessory when Blink confirms the device is gone, because removing it discards its room, name, scenes and automations. A device you delete in the Blink app leaves HomeKit about five minutes later, as long as Blink still lists other devices of the same kind. If you delete the last camera, doorbell or siren on the account, Blink's empty list looks the same as a failed response, so the accessory is kept and the log names it. Remove it from the Homebridge accessory cache.

### VPN Interference

Blink's authentication servers may reject login requests made through a VPN, returning HTTP 406 with no 2FA code sent. If you're unable to complete initial setup:

1. Disconnect your VPN
2. Restart the Homebridge child bridge
3. Complete 2FA verification
4. You can re-enable your VPN after authentication succeeds; sessions are persisted

### General

If you run into issues, check the [Homebridge troubleshooting wiki](https://github.com/homebridge/homebridge/wiki/Basic-Troubleshooting) first. If the problem persists, [open an issue](https://github.com/BitWise-0x/homebridge-blink-security/issues/new/choose) with as much detail as possible.

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines on bug reports, feature requests, and code contributions.

---

## Useful Resources

> **Read the full write-up:** [Homebridge SmartRent & Blink](https://bitwise0x.com/blog/homebridge-smartrent-blink), an architectural deep-dive into how both plugins map their respective APIs into HomeKit (HAP service composition, IMMI streaming, OAuth/2FA, motion polling).

- [MattTW/BlinkMonitorProtocol](https://github.com/MattTW/BlinkMonitorProtocol): Blink API documentation
- [fronzbot/blinkpy](https://github.com/fronzbot/blinkpy): Python Blink library (Home Assistant)
- [Homebridge Developer Documentation](https://developers.homebridge.io/)
- [Apple HomeKit Documentation](https://developer.apple.com/documentation/homekit/)

---

## License

[GNU GENERAL PUBLIC LICENSE, Version 3](https://www.gnu.org/licenses/gpl-3.0.en.html)

<!-- [![FOSSA Status](https://app.fossa.com/api/projects/custom%2B56237%2Fgithub.com%2FBitWise-0x%2Fhomebridge-blink-security.svg?type=large&issueType=license)](https://app.fossa.com/projects/custom%2B56237%2Fgithub.com%2FBitWise-0x%2Fhomebridge-blink-security?ref=badge_large&issueType=license) -->

---

## Disclaimer

This project is not endorsed by, directly affiliated with, maintained, authorized, or sponsored by Amazon.com, Inc., Immedia Semiconductor, or Apple Inc. All product and company names are the registered trademarks of their original owners. The use of any trade name or trademark is for identification and reference purposes only and does not imply any association with the trademark holder of their product brand.

<br>

---

<p align="center">
  <sub>A <a href="https://bitwise0x.com"><b>BitWise</b></a> product</sub>
</p>
