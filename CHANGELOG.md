# Changelog

All notable changes to this project will be documented in this file. See
[Conventional Commits](https://conventionalcommits.org) for commit guidelines.

## [2.5.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.3...v2.5.4) (2027-01-02)

### Bug Fixes

* **logging:** use routineInfo for doorbell press push ([#181](https://github.com/BitWise-0x/homebridge-blink-security/issues/181)) ([4042402](https://github.com/BitWise-0x/homebridge-blink-security/commit/40424023599ba2260a648932e9f89cb62e494882))

## [2.5.4-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.3...v2.5.4-beta.1) (2027-01-02)

### Bug Fixes

* **logging:** use routineInfo for doorbell press push ([#181](https://github.com/BitWise-0x/homebridge-blink-security/issues/181)) ([4042402](https://github.com/BitWise-0x/homebridge-blink-security/commit/40424023599ba2260a648932e9f89cb62e494882))

## [2.5.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.2...v2.5.3) (2026-12-30)

### Bug Fixes

* **config:** correct settings descriptions and defaults shown in the UI ([019630c](https://github.com/BitWise-0x/homebridge-blink-security/commit/019630c61bbd7b98f3e40d570f15bd32d2fed210))

## [2.5.3-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.2...v2.5.3-beta.1) (2026-12-30)

### Bug Fixes

* **config:** correct settings descriptions and defaults shown in the UI ([019630c](https://github.com/BitWise-0x/homebridge-blink-security/commit/019630c61bbd7b98f3e40d570f15bd32d2fed210))

## [2.5.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.1...v2.5.2) (2026-12-27)

### Bug Fixes

* **liveview:** do not blame audio settings when Blink ends a stream early ([9427d45](https://github.com/BitWise-0x/homebridge-blink-security/commit/9427d45e41fce028f1a3458832b52f1c6fcdfe70))

## [2.5.2-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.1...v2.5.2-beta.1) (2026-12-27)

### Bug Fixes

* **liveview:** do not blame audio settings when Blink ends a stream early ([9427d45](https://github.com/BitWise-0x/homebridge-blink-security/commit/9427d45e41fce028f1a3458832b52f1c6fcdfe70))

## [2.5.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.0...v2.5.1) (2026-12-25)

### Bug Fixes

* **liveview:** release finished WebRTC views from memory ([d26fd41](https://github.com/BitWise-0x/homebridge-blink-security/commit/d26fd414b7d8f10891a59911096874cd4ecca82e))

## [2.5.1-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.0...v2.5.1-beta.1) (2026-12-25)

### Bug Fixes

* **liveview:** release finished WebRTC views from memory ([d26fd41](https://github.com/BitWise-0x/homebridge-blink-security/commit/d26fd414b7d8f10891a59911096874cd4ecca82e))

## [2.5.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.9...v2.5.0) (2026-12-25)

### NEW! Features

* **liveview:** add WebRTC live view for the Mini Pan-Tilt 2K+ ([8975b2d](https://github.com/BitWise-0x/homebridge-blink-security/commit/8975b2d9ce3175267830951000681d0ba4e61fcf)), references [#138](https://github.com/BitWise-0x/homebridge-blink-security/issues/138)

### Bug Fixes

* **liveview:** let Blink read the close of a WebRTC view ([3c97371](https://github.com/BitWise-0x/homebridge-blink-security/commit/3c97371c46cb4c34fef4b3f5c09889c5101fb444))
* **liveview:** mask SRTP keys and addresses in ffmpeg log lines ([a791b90](https://github.com/BitWise-0x/homebridge-blink-security/commit/a791b9029f26c8193fd4d911b1fc6fd88036328a))
* **release:** publish the 2.5.0-beta.3 changes ([dc6ad2b](https://github.com/BitWise-0x/homebridge-blink-security/commit/dc6ad2b71c4525231f324f0eedb8db85a183ccc8))
* **liveview:** read the H.264 parameters without a dynamic pattern ([7f944df](https://github.com/BitWise-0x/homebridge-blink-security/commit/7f944df78f7dffc03cf7f348a65b7129774923d7))
* require Node 22.12 or later ([c5a74e4](https://github.com/BitWise-0x/homebridge-blink-security/commit/c5a74e4d3c889318716251cc58f6e5cabcb65023))
* **liveview:** start WebRTC views on the first keyframe and wait out a busy camera ([71fe079](https://github.com/BitWise-0x/homebridge-blink-security/commit/71fe079d32db9a3ea2cc11afe13c95fbc50dfd7d))
* **liveview:** stream RMS relay cameras over WebRTC ([2417f8e](https://github.com/BitWise-0x/homebridge-blink-security/commit/2417f8e85f1e4a19464c589f330333cdeb4af5de)), references [#138](https://github.com/BitWise-0x/homebridge-blink-security/issues/138)

## [2.5.0-beta.7](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.0-beta.6...v2.5.0-beta.7) (2026-12-25)

### Bug Fixes

* **liveview:** read the H.264 parameters without a dynamic pattern ([7f944df](https://github.com/BitWise-0x/homebridge-blink-security/commit/7f944df78f7dffc03cf7f348a65b7129774923d7))

## [2.5.0-beta.6](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.0-beta.5...v2.5.0-beta.6) (2026-12-25)

### Bug Fixes

* **liveview:** let Blink read the close of a WebRTC view ([3c97371](https://github.com/BitWise-0x/homebridge-blink-security/commit/3c97371c46cb4c34fef4b3f5c09889c5101fb444))

## [2.5.0-beta.5](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.0-beta.4...v2.5.0-beta.5) (2026-12-25)

### Bug Fixes

* **liveview:** start WebRTC views on the first keyframe and wait out a busy camera ([71fe079](https://github.com/BitWise-0x/homebridge-blink-security/commit/71fe079d32db9a3ea2cc11afe13c95fbc50dfd7d))

## [2.5.0-beta.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.0-beta.3...v2.5.0-beta.4) (2026-12-25)

### Bug Fixes

* **release:** publish the 2.5.0-beta.3 changes ([dc6ad2b](https://github.com/BitWise-0x/homebridge-blink-security/commit/dc6ad2b71c4525231f324f0eedb8db85a183ccc8))

## [2.5.0-beta.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.0-beta.2...v2.5.0-beta.3) (2026-12-25)

### Bug Fixes

* **liveview:** stream RMS relay cameras over WebRTC ([2417f8e](https://github.com/BitWise-0x/homebridge-blink-security/commit/2417f8e85f1e4a19464c589f330333cdeb4af5de)), references [#138](https://github.com/BitWise-0x/homebridge-blink-security/issues/138)

## [2.5.0-beta.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.5.0-beta.1...v2.5.0-beta.2) (2026-12-25)

### Bug Fixes

* **liveview:** mask SRTP keys and addresses in ffmpeg log lines ([a791b90](https://github.com/BitWise-0x/homebridge-blink-security/commit/a791b9029f26c8193fd4d911b1fc6fd88036328a))
* require Node 22.12 or later ([c5a74e4](https://github.com/BitWise-0x/homebridge-blink-security/commit/c5a74e4d3c889318716251cc58f6e5cabcb65023))

## [2.5.0-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.9...v2.5.0-beta.1) (2026-12-25)

### NEW! Features

* **liveview:** add WebRTC live view for the Mini Pan-Tilt 2K+ ([8975b2d](https://github.com/BitWise-0x/homebridge-blink-security/commit/8975b2d9ce3175267830951000681d0ba4e61fcf)), references [#138](https://github.com/BitWise-0x/homebridge-blink-security/issues/138)

## [2.4.9](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.8...v2.4.9) (2026-12-25)

### Bug Fixes

* **motion:** ignore live view clips when detecting motion ([e645641](https://github.com/BitWise-0x/homebridge-blink-security/commit/e645641526e51e6788d4b34015276037a32ecd8b))

## [2.4.9-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.8...v2.4.9-beta.1) (2026-12-24)

### Bug Fixes

* **motion:** ignore live view clips when detecting motion ([e645641](https://github.com/BitWise-0x/homebridge-blink-security/commit/e645641526e51e6788d4b34015276037a32ecd8b))

## [2.4.8](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.7...v2.4.8) (2026-12-24)

### Bug Fixes

* **deps:** update camera-utils to 4.0.0 ([fefb4bf](https://github.com/BitWise-0x/homebridge-blink-security/commit/fefb4bfe1c401088b96e9f89d31d7fc3c4bc9af6))

## [2.4.8-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.7...v2.4.8-beta.1) (2026-12-24)

### Bug Fixes

* **deps:** update camera-utils to 4.0.0 ([fefb4bf](https://github.com/BitWise-0x/homebridge-blink-security/commit/fefb4bfe1c401088b96e9f89d31d7fc3c4bc9af6))

## [2.4.7](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.6...v2.4.7) (2026-12-22)

### Bug Fixes

* **log:** warn only after three failed polls in a row ([9c256a9](https://github.com/BitWise-0x/homebridge-blink-security/commit/9c256a9f3d2ca1ef94b97afe792091d4f0a1811d))

## [2.4.7-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.6...v2.4.7-beta.1) (2026-12-22)

### Bug Fixes

* **log:** warn only after three failed polls in a row ([9c256a9](https://github.com/BitWise-0x/homebridge-blink-security/commit/9c256a9f3d2ca1ef94b97afe792091d4f0a1811d))

## [2.4.6](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.5...v2.4.6) (2026-12-20)

### Bug Fixes

* **streaming:** log no stop for a live view that never started ([3e029f9](https://github.com/BitWise-0x/homebridge-blink-security/commit/3e029f95316e4f32e9e64784130f6da049e8235a))

## [2.4.6-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.5...v2.4.6-beta.1) (2026-12-20)

### Bug Fixes

* **streaming:** log no stop for a live view that never started ([3e029f9](https://github.com/BitWise-0x/homebridge-blink-security/commit/3e029f95316e4f32e9e64784130f6da049e8235a))

## [2.4.5](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.4...v2.4.5) (2026-12-19)

### Bug Fixes

* **streaming:** retry a live view whose relay sends no video ([ea4388c](https://github.com/BitWise-0x/homebridge-blink-security/commit/ea4388cc666a66f6a4efe46eaa5d4f30255e5dbd))

## [2.4.5-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.4...v2.4.5-beta.1) (2026-12-19)

### Bug Fixes

* **streaming:** retry a live view whose relay sends no video ([ea4388c](https://github.com/BitWise-0x/homebridge-blink-security/commit/ea4388cc666a66f6a4efe46eaa5d4f30255e5dbd))

## [2.4.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.3...v2.4.4) (2026-12-19)

### Bug Fixes

* **streaming:** retry a live view that ends before video arrives ([4c711ac](https://github.com/BitWise-0x/homebridge-blink-security/commit/4c711acc6f153f028f0d416359eaf614936e9d4e))

## [2.4.4-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.3...v2.4.4-beta.1) (2026-12-19)

### Bug Fixes

* **streaming:** retry a live view that ends before video arrives ([4c711ac](https://github.com/BitWise-0x/homebridge-blink-security/commit/4c711acc6f153f028f0d416359eaf614936e9d4e))

## [2.4.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.2...v2.4.3) (2026-12-19)

### Bug Fixes

* **streaming:** hold thumbnail refreshes during live views and retry dropped streams ([3f14125](https://github.com/BitWise-0x/homebridge-blink-security/commit/3f14125ba8018db5c1727bfa04e9deabd6e93d69))

## [2.4.3-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.2...v2.4.3-beta.1) (2026-12-19)

### Bug Fixes

* **streaming:** hold thumbnail refreshes during live views and retry dropped streams ([3f14125](https://github.com/BitWise-0x/homebridge-blink-security/commit/3f14125ba8018db5c1727bfa04e9deabd6e93d69))

## [2.4.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.1...v2.4.2) (2026-12-19)

### Bug Fixes

* **streaming:** skip live view requests while Blink's RMS session is open ([314965c](https://github.com/BitWise-0x/homebridge-blink-security/commit/314965cd3ba91a371a04255e50c1ca6d992ae644))

## [2.4.2-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.1...v2.4.2-beta.1) (2026-12-19)

### Bug Fixes

* **streaming:** skip live view requests while Blink's RMS session is open ([314965c](https://github.com/BitWise-0x/homebridge-blink-security/commit/314965cd3ba91a371a04255e50c1ca6d992ae644))

## [2.4.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.0...v2.4.1) (2026-12-19)

### Bug Fixes

* **streaming:** use the liveview URL's port and answer HomeKit before Blink ([4e8f69e](https://github.com/BitWise-0x/homebridge-blink-security/commit/4e8f69e54b2998f19ca6cf1dd616683afcb19f1f))

## [2.4.1-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.0...v2.4.1-beta.1) (2026-12-19)

### Bug Fixes

* **streaming:** use the liveview URL's port and answer HomeKit before Blink ([4e8f69e](https://github.com/BitWise-0x/homebridge-blink-security/commit/4e8f69e54b2998f19ca6cf1dd616683afcb19f1f))

## [2.4.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.3.3...v2.4.0) (2026-12-17)

### NEW! Features

* **streaming:** enable one-way audio for XT/XT2 RTSP cameras ([1c4e277](https://github.com/BitWise-0x/homebridge-blink-security/commit/1c4e2773ec000c8c11b2900042050f373d2b407c))

### Bug Fixes

* **streaming:** keep the XT stream from its last PAT until ffmpeg connects ([a67f7c8](https://github.com/BitWise-0x/homebridge-blink-security/commit/a67f7c84e0f794b536b7d3e92eb8c95a0a6468a9))

## [2.4.0-beta.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.4.0-beta.1...v2.4.0-beta.2) (2026-12-17)

### Bug Fixes

* **streaming:** keep the XT stream from its last PAT until ffmpeg connects ([a67f7c8](https://github.com/BitWise-0x/homebridge-blink-security/commit/a67f7c84e0f794b536b7d3e92eb8c95a0a6468a9))

## [2.4.0-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.3.3...v2.4.0-beta.1) (2026-12-17)

### NEW! Features

* **streaming:** enable one-way audio for XT/XT2 RTSP cameras ([1c4e277](https://github.com/BitWise-0x/homebridge-blink-security/commit/1c4e2773ec000c8c11b2900042050f373d2b407c))

## [2.3.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.3.2...v2.3.3) (2026-12-15)

### Bug Fixes

* **config:** remove enable-startup-diagnostic, which had no effect ([3f446fd](https://github.com/BitWise-0x/homebridge-blink-security/commit/3f446fdce5a69220f352c719e301f00a57b98848))

## [2.3.3-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.3.2...v2.3.3-beta.1) (2026-12-15)

### Bug Fixes

* **config:** remove enable-startup-diagnostic, which had no effect ([3f446fd](https://github.com/BitWise-0x/homebridge-blink-security/commit/3f446fdce5a69220f352c719e301f00a57b98848))

## [2.3.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.3.1...v2.3.2) (2026-12-14)

### Bug Fixes

* **accessories:** clean names HomeKit rejects and drop the doubled Blink prefix ([8b2a93a](https://github.com/BitWise-0x/homebridge-blink-security/commit/8b2a93a3cdd040d5df3aa0c358d4f9dd6c523f41)), closes [#138](https://github.com/BitWise-0x/homebridge-blink-security/issues/138)
* **accessories:** drop the doubled prefix from accessories renamed in Blink ([c8cb16c](https://github.com/BitWise-0x/homebridge-blink-security/commit/c8cb16c1f54a6753943fbd7312a8ae8e384ba5e6))
* **diagnostics:** recognize sedona cameras ([29c823f](https://github.com/BitWise-0x/homebridge-blink-security/commit/29c823fcc4255101df7d8a818c48576a1f39441d))

## [2.3.2-beta.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.3.2-beta.1...v2.3.2-beta.2) (2026-12-14)

### Bug Fixes

* **accessories:** drop the doubled prefix from accessories renamed in Blink ([c8cb16c](https://github.com/BitWise-0x/homebridge-blink-security/commit/c8cb16c1f54a6753943fbd7312a8ae8e384ba5e6))

## [2.3.2-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.3.1...v2.3.2-beta.1) (2026-12-14)

### Bug Fixes

* **accessories:** clean names HomeKit rejects and drop the doubled Blink prefix ([8b2a93a](https://github.com/BitWise-0x/homebridge-blink-security/commit/8b2a93a3cdd040d5df3aa0c358d4f9dd6c523f41)), closes [#138](https://github.com/BitWise-0x/homebridge-blink-security/issues/138)
* **diagnostics:** recognize sedona cameras ([29c823f](https://github.com/BitWise-0x/homebridge-blink-security/commit/29c823fcc4255101df7d8a818c48576a1f39441d))

## [2.3.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.3.0...v2.3.1) (2026-12-14)

### Bug Fixes

* **diagnostics:** recognize sonoran, dunlin and newer doorbell types ([226f243](https://github.com/BitWise-0x/homebridge-blink-security/commit/226f243ef42cdf4291af3b2ab8a6b3c27d93dc22)), closes [#141](https://github.com/BitWise-0x/homebridge-blink-security/issues/141)

## [2.3.1-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.3.0...v2.3.1-beta.1) (2026-12-14)

### Bug Fixes

* **diagnostics:** recognize sonoran, dunlin and newer doorbell types ([226f243](https://github.com/BitWise-0x/homebridge-blink-security/commit/226f243ef42cdf4291af3b2ab8a6b3c27d93dc22)), closes [#141](https://github.com/BitWise-0x/homebridge-blink-security/issues/141)

## [2.3.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.2.1...v2.3.0) (2026-12-13)

### NEW! Features

* **diagnostics:** report Blink's reasons and new device types ([21f4ae3](https://github.com/BitWise-0x/homebridge-blink-security/commit/21f4ae389b5660dda6b977710d357405c6093277)), closes [#138](https://github.com/BitWise-0x/homebridge-blink-security/issues/138)

### Bug Fixes

* **media:** cache refused media lists and close failed live view sockets ([a3e9762](https://github.com/BitWise-0x/homebridge-blink-security/commit/a3e9762d813892e81be276e16cd94a62e61c4f81))
* **motion:** read clips from Blink's v4 media list ([1a2dd29](https://github.com/BitWise-0x/homebridge-blink-security/commit/1a2dd29bd38908cc8bd0ec8b66ed9f4334edb76a))
* **liveview:** share stream setup between start and retry ([79531e9](https://github.com/BitWise-0x/homebridge-blink-security/commit/79531e98dcc54b878631401ead630bf6fd1da3e9))

## [2.3.0-beta.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.3.0-beta.1...v2.3.0-beta.2) (2026-12-13)

### Bug Fixes

* **media:** cache refused media lists and close failed live view sockets ([a3e9762](https://github.com/BitWise-0x/homebridge-blink-security/commit/a3e9762d813892e81be276e16cd94a62e61c4f81))

## [2.3.0-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.2.2-beta.1...v2.3.0-beta.1) (2026-12-13)

### NEW! Features

* **diagnostics:** report Blink's reasons and new device types ([21f4ae3](https://github.com/BitWise-0x/homebridge-blink-security/commit/21f4ae389b5660dda6b977710d357405c6093277)), closes [#138](https://github.com/BitWise-0x/homebridge-blink-security/issues/138)

### Bug Fixes

* **liveview:** share stream setup between start and retry ([79531e9](https://github.com/BitWise-0x/homebridge-blink-security/commit/79531e98dcc54b878631401ead630bf6fd1da3e9))

## [2.2.2-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.2.1...v2.2.2-beta.1) (2026-12-13)

### Bug Fixes

* **motion:** read clips from Blink's v4 media list ([1a2dd29](https://github.com/BitWise-0x/homebridge-blink-security/commit/1a2dd29bd38908cc8bd0ec8b66ed9f4334edb76a))

## [2.2.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.2.0...v2.2.1) (2026-12-11)

### Performance Improvements

* stop loading Homebridge's entry point at plugin startup ([154c19d](https://github.com/BitWise-0x/homebridge-blink-security/commit/154c19dfe50ed2cc85a8e93081896230f7a0c426))

## [2.2.1-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.2.0...v2.2.1-beta.1) (2026-12-11)

### Performance Improvements

* stop loading Homebridge's entry point at plugin startup ([154c19d](https://github.com/BitWise-0x/homebridge-blink-security/commit/154c19dfe50ed2cc85a8e93081896230f7a0c426))

## [2.2.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.4...v2.2.0) (2026-12-11)

### NEW! Features

* **push:** drive camera motion sensors from Blink motion pushes ([ba0f3d4](https://github.com/BitWise-0x/homebridge-blink-security/commit/ba0f3d40ca2699a95e2d1e6fffee3feb9ed99975)), closes [#123](https://github.com/BitWise-0x/homebridge-blink-security/issues/123)

## [2.2.0-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.4...v2.2.0-beta.1) (2026-12-11)

### NEW! Features

* **push:** drive camera motion sensors from Blink motion pushes ([ba0f3d4](https://github.com/BitWise-0x/homebridge-blink-security/commit/ba0f3d40ca2699a95e2d1e6fffee3feb9ed99975)), closes [#123](https://github.com/BitWise-0x/homebridge-blink-security/issues/123)

## [2.1.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.3...v2.1.4) (2026-12-11)

### Bug Fixes

* **logging:** make verbose and debug logging show debug output ([d471430](https://github.com/BitWise-0x/homebridge-blink-security/commit/d471430be6a7553d1a8748455d5f567454a34ec5))

## [2.1.4-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.3...v2.1.4-beta.1) (2026-12-11)

### Bug Fixes

* **logging:** make verbose and debug logging show debug output ([d471430](https://github.com/BitWise-0x/homebridge-blink-security/commit/d471430be6a7553d1a8748455d5f567454a34ec5))

## [2.1.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.2...v2.1.3) (2026-12-11)

### Bug Fixes

* **push:** register the token with the account's client id ([#121](https://github.com/BitWise-0x/homebridge-blink-security/issues/121)) ([dfd4597](https://github.com/BitWise-0x/homebridge-blink-security/commit/dfd4597bdf7bf73e8ee3760677afea9395fac720))
* **log:** say which poll failed and when the next poll runs ([ca6d363](https://github.com/BitWise-0x/homebridge-blink-security/commit/ca6d36326dd339ab4158b161ddecad6e2695f172))
* **push:** survive a push receiver destroyed before it connects ([#122](https://github.com/BitWise-0x/homebridge-blink-security/issues/122)) ([4f706cf](https://github.com/BitWise-0x/homebridge-blink-security/commit/4f706cf12310e602dd882cb27b10d130653a9fc4))

## [2.1.3-beta.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.3-beta.1...v2.1.3-beta.2) (2026-12-11)

### Bug Fixes

* **log:** say which poll failed and when the next poll runs ([ca6d363](https://github.com/BitWise-0x/homebridge-blink-security/commit/ca6d36326dd339ab4158b161ddecad6e2695f172))

## [2.1.3-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.2...v2.1.3-beta.1) (2026-12-10)

### Bug Fixes

* **push:** register the token with the account's client id ([#121](https://github.com/BitWise-0x/homebridge-blink-security/issues/121)) ([dfd4597](https://github.com/BitWise-0x/homebridge-blink-security/commit/dfd4597bdf7bf73e8ee3760677afea9395fac720))
* **push:** survive a push receiver destroyed before it connects ([#122](https://github.com/BitWise-0x/homebridge-blink-security/issues/122)) ([4f706cf](https://github.com/BitWise-0x/homebridge-blink-security/commit/4f706cf12310e602dd882cb27b10d130653a9fc4))

## [2.1.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.1...v2.1.2) (2026-11-14)

### Bug Fixes

* **deps:** bump axios ([9ec4d35](https://github.com/BitWise-0x/homebridge-blink-security/commit/9ec4d35e29b4b123e9005aabdda8dceab39e4e93))

## [2.1.2-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.1...v2.1.2-beta.1) (2026-11-13)

### Bug Fixes

* **deps:** bump axios ([9ec4d35](https://github.com/BitWise-0x/homebridge-blink-security/commit/9ec4d35e29b4b123e9005aabdda8dceab39e4e93))

## [2.1.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.0...v2.1.1) (2026-11-08)

### Bug Fixes

* back off on Blink rate limits and sign-in lockouts instead of retrying ([b0ba6b4](https://github.com/BitWise-0x/homebridge-blink-security/commit/b0ba6b413ce676b9fbe934b099a597819b64123b))

## [2.1.1-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.0...v2.1.1-beta.1) (2026-11-08)

### Bug Fixes

* back off on Blink rate limits and sign-in lockouts instead of retrying ([b0ba6b4](https://github.com/BitWise-0x/homebridge-blink-security/commit/b0ba6b413ce676b9fbe934b099a597819b64123b))

## [2.1.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.11...v2.1.0) (2026-11-08)

### NEW! Features

* **push:** doorbell presses from Blink push notifications ([#92](https://github.com/BitWise-0x/homebridge-blink-security/issues/92)) ([7644670](https://github.com/BitWise-0x/homebridge-blink-security/commit/7644670dc8dd02acedcf0e352388986809a5080b))
* **push:** finish the push sign-in as soon as the callback is saved ([c46de57](https://github.com/BitWise-0x/homebridge-blink-security/commit/c46de57826602b96003d66a15b5bdc87fe27ed1c))
* **liveview:** optional re-encode of IMMI live view (liveview-transcode) ([#86](https://github.com/BitWise-0x/homebridge-blink-security/issues/86)) ([bfb8ce1](https://github.com/BitWise-0x/homebridge-blink-security/commit/bfb8ce1dfeff907c159b192c2bb95e60ea5058d0))

### Bug Fixes

* **client:** retry temporary DNS and connect failures ([838c62a](https://github.com/BitWise-0x/homebridge-blink-security/commit/838c62ad6af1259644c62cece791e4e377a16a25)), closes [#85](https://github.com/BitWise-0x/homebridge-blink-security/issues/85)
* **doorbell:** ring once when push and polling both see a press ([9b51de4](https://github.com/BitWise-0x/homebridge-blink-security/commit/9b51de4a43a18159fcd972de144ec53a83262ec8))
* **push:** show the sign-in prompt as numbered steps and repeat it every 5 minutes ([fba501d](https://github.com/BitWise-0x/homebridge-blink-security/commit/fba501defec5f57e01941bbde1c705ee7f0b3eb2))

## [2.1.0-beta.6](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.0-beta.5...v2.1.0-beta.6) (2026-11-08)

### Bug Fixes

* **push:** show the sign-in prompt as numbered steps and repeat it every 5 minutes ([fba501d](https://github.com/BitWise-0x/homebridge-blink-security/commit/fba501defec5f57e01941bbde1c705ee7f0b3eb2))

## [2.1.0-beta.5](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.0-beta.4...v2.1.0-beta.5) (2026-11-07)

### Features

* **push:** finish the push sign-in as soon as the callback is saved ([c46de57](https://github.com/BitWise-0x/homebridge-blink-security/commit/c46de57826602b96003d66a15b5bdc87fe27ed1c))

### Bug Fixes

* **doorbell:** ring once when push and polling both see a press ([9b51de4](https://github.com/BitWise-0x/homebridge-blink-security/commit/9b51de4a43a18159fcd972de144ec53a83262ec8))

## [2.1.0-beta.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.0-beta.3...v2.1.0-beta.4) (2026-11-07)

### Bug Fixes

* **deps:** bump follow-redirects from 1.16.1 to 1.16.2 ([da096a5](https://github.com/BitWise-0x/homebridge-blink-security/commit/da096a5361aa73515f60c799d820104e5a909072))
* **deps:** bump node-forge and homebridge-config-ui-x ([7a48079](https://github.com/BitWise-0x/homebridge-blink-security/commit/7a480790b76db773ec0ea250733933300e86cc30))

## [2.1.0-beta.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.0-beta.2...v2.1.0-beta.3) (2026-11-07)

### Features

* **liveview:** optional re-encode of IMMI live view (liveview-transcode) ([#86](https://github.com/BitWise-0x/homebridge-blink-security/issues/86)) ([bfb8ce1](https://github.com/BitWise-0x/homebridge-blink-security/commit/bfb8ce1dfeff907c159b192c2bb95e60ea5058d0))

## [2.1.0-beta.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.1.0-beta.1...v2.1.0-beta.2) (2026-11-07)

### Bug Fixes

* **client:** retry temporary DNS and connect failures ([838c62a](https://github.com/BitWise-0x/homebridge-blink-security/commit/838c62ad6af1259644c62cece791e4e377a16a25)), closes [#85](https://github.com/BitWise-0x/homebridge-blink-security/issues/85)

## [2.1.0-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.10...v2.1.0-beta.1) (2026-11-02)

### Features

* **push:** doorbell presses from Blink push notifications ([#92](https://github.com/BitWise-0x/homebridge-blink-security/issues/92)) ([7644670](https://github.com/BitWise-0x/homebridge-blink-security/commit/7644670dc8dd02acedcf0e352388986809a5080b))
## [2.0.11](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.10...v2.0.11) (2026-11-07)

### Bug Fixes

* **deps:** bump follow-redirects from 1.16.1 to 1.16.2 ([da096a5](https://github.com/BitWise-0x/homebridge-blink-security/commit/da096a5361aa73515f60c799d820104e5a909072))
* **deps:** bump node-forge and homebridge-config-ui-x ([7a48079](https://github.com/BitWise-0x/homebridge-blink-security/commit/7a480790b76db773ec0ea250733933300e86cc30))

## [2.0.10](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.9...v2.0.10) (2026-10-30)

### Bug Fixes

* **deps:** bump axios ([366d52a](https://github.com/BitWise-0x/homebridge-blink-security/commit/366d52ac9c00e3be74b7653d5c67808bb09f245a))

## [2.0.9](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.8...v2.0.9) (2026-10-29)

### Bug Fixes

* **motion:** ignore snapshot media when detecting motion ([af59fec](https://github.com/BitWise-0x/homebridge-blink-security/commit/af59fecf59d0d362f57b5fe7d70156a6124d9374))

## [2.0.8](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.7...v2.0.8) (2026-10-29)

### Bug Fixes

* **deps:** pin systeminformation to 5.33.18 ([bc3bf8b](https://github.com/BitWise-0x/homebridge-blink-security/commit/bc3bf8b4f3b084fa1b9b8c6b69f2130f19d6959e))

## [2.0.7](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.6...v2.0.7) (2026-10-29)

### Bug Fixes

* **engines:** support Node.js 26 ([d6e2272](https://github.com/BitWise-0x/homebridge-blink-security/commit/d6e22726c57cb6d7b5b6740760f63e05602fb5fe)), closes [#90](https://github.com/BitWise-0x/homebridge-blink-security/issues/90)

## [2.0.6](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.5...v2.0.6) (2026-10-21)

### Bug Fixes

* **deps:** bump follow-redirects from 1.16.0 to 1.16.1 ([937ba59](https://github.com/BitWise-0x/homebridge-blink-security/commit/937ba59e3e40027f23e1f765f3f10bf1f61a318d))

## [2.0.5](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.4...v2.0.5) (2026-10-19)

### Bug Fixes

* **thumbnails:** keep the last good thumbnail when a fetch fails ([dda41e6](https://github.com/BitWise-0x/homebridge-blink-security/commit/dda41e64805da5d3417266069826460972c432e9)), closes [#84](https://github.com/BitWise-0x/homebridge-blink-security/issues/84)
* **thumbnails:** stop re-sending a failed thumbnail capture ([5145f7c](https://github.com/BitWise-0x/homebridge-blink-security/commit/5145f7c18e1131147eec6908b94e20e52ec699d1)), closes [#84](https://github.com/BitWise-0x/homebridge-blink-security/issues/84)

## [2.0.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.3...v2.0.4) (2026-10-18)

### Bug Fixes

* **thumbnails:** refresh thumbnails while the system is disarmed ([255780b](https://github.com/BitWise-0x/homebridge-blink-security/commit/255780b165a46e70c982177170088dc5462dc10b)), closes [#84](https://github.com/BitWise-0x/homebridge-blink-security/issues/84)

## [2.0.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.2...v2.0.3) (2026-10-14)

### Bug Fixes

* **streaming:** advertise a reachable Live View stream address ([#80](https://github.com/BitWise-0x/homebridge-blink-security/issues/80)) ([1e04321](https://github.com/BitWise-0x/homebridge-blink-security/commit/1e043212c79aa2266246ee28978e4bb4ba9a2fef))

## [2.0.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.1...v2.0.2) (2026-10-04)

### Bug Fixes

* **deps:** bump fast-uri from 4.1.4 to 4.2.1 ([b6363ff](https://github.com/BitWise-0x/homebridge-blink-security/commit/b6363ff8ee39ed261100a51ef62d8a745ac00086))
* **deps:** bump undici ([513ac72](https://github.com/BitWise-0x/homebridge-blink-security/commit/513ac724029d2f51f2a863a45829f7e553348e8f))

## [2.0.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v2.0.0...v2.0.1) (2026-10-04)

### Bug Fixes

* **platform:** keep accessories until Blink confirms their device is gone ([4550c85](https://github.com/BitWise-0x/homebridge-blink-security/commit/4550c85574b4bfcd33e472d83ad88fb4a2d150c9)), closes [#76](https://github.com/BitWise-0x/homebridge-blink-security/issues/76)

## [2.0.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.13.0...v2.0.0) (2026-09-29)

### ⚠ BREAKING CHANGES

* requires Node.js 22.10.0+ or 24.0.0+. Node 18 and 20 are no longer supported.

### Features

* drop Node 18 and 20 support ([0672cb8](https://github.com/BitWise-0x/homebridge-blink-security/commit/0672cb8908fe3c91c1b3651015f09564730c7a37))

## [1.13.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.5...v1.13.0) (2026-09-04)

### Features

* **audio:** add optional audio-filter config for Live View audio ([9019895](https://github.com/BitWise-0x/homebridge-blink-security/commit/901989540fbfd87a4b644659c7c82841425461d2))

## [1.12.5](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.4...v1.12.5) (2026-09-04)

### Bug Fixes

* **release:** pin conventional-changelog preset to v9 ([fc53a4f](https://github.com/BitWise-0x/homebridge-blink-security/commit/fc53a4fbfa2156dde2a3266378035809e9fa4c56))

## [1.12.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.3...v1.12.4) (2026-09-04)

### Bug Fixes

* **deps:** patch dev-scope advisories and unblock dependabot automation ([bf5d465](https://github.com/BitWise-0x/homebridge-blink-security/commit/bf5d465322b116caa9d4c3adaf5c930637b76329))

## [1.12.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.2...v1.12.3) (2026-07-26)

### Bug Fixes

* **poll:** raise poll cycle timeout above the client request timeout ([85bf81c](https://github.com/BitWise-0x/homebridge-blink-security/commit/85bf81c95482fb30c09fa5f0138d2ba10a2da842))

## [1.12.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.1...v1.12.2) (2026-07-26)

### Bug Fixes

* **deps:** override @fastify/static to patched 10.1.2 ([29ffc9f](https://github.com/BitWise-0x/homebridge-blink-security/commit/29ffc9f2ba49e6338658086c931da1581e916031))

## [1.12.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0...v1.12.1) (2026-07-25)

### Bug Fixes

* **poll:** keep the poll loop alive when a request stalls ([f2e293c](https://github.com/BitWise-0x/homebridge-blink-security/commit/f2e293cf60bc9e61e43e30bf789a59d4c2b372c1))

## [1.12.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.11.2...v1.12.0) (2026-07-24)

### Features

* **motion:** fall back to sync module local storage for motion events ([#55](https://github.com/BitWise-0x/homebridge-blink-security/issues/55)) ([c556181](https://github.com/BitWise-0x/homebridge-blink-security/commit/c5561810afa668b2bf05cf51640d5a1649b7cd05))
* **alarm:** make motion alarm triggering opt-in and fix state oscillation ([731d69f](https://github.com/BitWise-0x/homebridge-blink-security/commit/731d69fc8715737b49a95ace9a92d9c0bd7bc95b))

### Bug Fixes

* **motion:** add debug tracing to the motion decision path ([54f5b9d](https://github.com/BitWise-0x/homebridge-blink-security/commit/54f5b9dc2ae8716e74f9f65e13415c7b3fc28cf8))
* **motion:** baseline first local storage manifest read to stop restart replays ([#56](https://github.com/BitWise-0x/homebridge-blink-security/issues/56)) ([86de291](https://github.com/BitWise-0x/homebridge-blink-security/commit/86de2911b9e58a7bd86ba247267bb6f961b4b054))
* **devices:** correct local storage motion, device routing and accessory lifecycle ([0019ae2](https://github.com/BitWise-0x/homebridge-blink-security/commit/0019ae21b838fa397b50f51811820cbc936f1f05))
* **motion:** fire clips recorded while armed that surface after disarm ([ab4c7a0](https://github.com/BitWise-0x/homebridge-blink-security/commit/ab4c7a00d8da77e67d9552bf20bc4abcc5f7e628))
* **motion:** make local storage manifest polling resilient to busy networks ([#55](https://github.com/BitWise-0x/homebridge-blink-security/issues/55)) ([5c370aa](https://github.com/BitWise-0x/homebridge-blink-security/commit/5c370aa8b0cc88aca869db3fb5618caad406c941))
* **motion:** measure local storage clip freshness from discovery time ([#55](https://github.com/BitWise-0x/homebridge-blink-security/issues/55)) ([78cf404](https://github.com/BitWise-0x/homebridge-blink-security/commit/78cf4043a20ee508b963fc5afc0c1c8f810d8d8e))
* **polling:** push accessory updates even when the status refresh fails ([6ae0681](https://github.com/BitWise-0x/homebridge-blink-security/commit/6ae0681eb14f76dd41d38da9edf4c52b6f0cde21))
* **deps:** resolve transitive advisories through overrides ([ea1e3b0](https://github.com/BitWise-0x/homebridge-blink-security/commit/ea1e3b0e0a8a746241df2cb418fb2ead6084fd89))
* **motion:** stop gating motion on the homescreen check-in timestamp ([30871fc](https://github.com/BitWise-0x/homebridge-blink-security/commit/30871fc0a5f12fe3affc5b3a1672c1569fc68b9a))
* **logging:** stop reporting non-camera homescreen groups as unsupported ([82e8fd8](https://github.com/BitWise-0x/homebridge-blink-security/commit/82e8fd813d7dd4e528e678fdf987f6fcaa58548d))

### Performance Improvements

* **polling:** poll camera status every 20 seconds by default ([a38bd72](https://github.com/BitWise-0x/homebridge-blink-security/commit/a38bd7254911b1b16fd111f0ad540b1a7c1ee4f6))

## [1.12.0-beta.12](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0-beta.11...v1.12.0-beta.12) (2026-07-24)

### Features

* **alarm:** make motion alarm triggering opt-in and fix state oscillation ([731d69f](https://github.com/BitWise-0x/homebridge-blink-security/commit/731d69fc8715737b49a95ace9a92d9c0bd7bc95b))

## [1.12.0-beta.11](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0-beta.10...v1.12.0-beta.11) (2026-07-24)

### Bug Fixes

* **polling:** push accessory updates even when the status refresh fails ([6ae0681](https://github.com/BitWise-0x/homebridge-blink-security/commit/6ae0681eb14f76dd41d38da9edf4c52b6f0cde21))

## [1.12.0-beta.10](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0-beta.9...v1.12.0-beta.10) (2026-07-24)

### Bug Fixes

* **motion:** fire clips recorded while armed that surface after disarm ([ab4c7a0](https://github.com/BitWise-0x/homebridge-blink-security/commit/ab4c7a00d8da77e67d9552bf20bc4abcc5f7e628))

### Performance Improvements

* **polling:** poll camera status every 20 seconds by default ([a38bd72](https://github.com/BitWise-0x/homebridge-blink-security/commit/a38bd7254911b1b16fd111f0ad540b1a7c1ee4f6))

## [1.12.0-beta.9](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0-beta.8...v1.12.0-beta.9) (2026-07-24)

### Bug Fixes

* **motion:** add debug tracing to the motion decision path ([54f5b9d](https://github.com/BitWise-0x/homebridge-blink-security/commit/54f5b9dc2ae8716e74f9f65e13415c7b3fc28cf8))

## [1.12.0-beta.8](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0-beta.7...v1.12.0-beta.8) (2026-07-24)

### Bug Fixes

* **logging:** stop reporting non-camera homescreen groups as unsupported ([82e8fd8](https://github.com/BitWise-0x/homebridge-blink-security/commit/82e8fd813d7dd4e528e678fdf987f6fcaa58548d))

## [1.12.0-beta.7](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0-beta.6...v1.12.0-beta.7) (2026-07-24)

### Bug Fixes

* **motion:** stop gating motion on the homescreen check-in timestamp ([30871fc](https://github.com/BitWise-0x/homebridge-blink-security/commit/30871fc0a5f12fe3affc5b3a1672c1569fc68b9a))

## [1.12.0-beta.6](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0-beta.5...v1.12.0-beta.6) (2026-07-23)

### Bug Fixes

* **deps:** resolve transitive advisories through overrides ([ea1e3b0](https://github.com/BitWise-0x/homebridge-blink-security/commit/ea1e3b0e0a8a746241df2cb418fb2ead6084fd89))

## [1.12.0-beta.5](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0-beta.4...v1.12.0-beta.5) (2026-07-23)

### Bug Fixes

* **devices:** correct local storage motion, device routing and accessory lifecycle ([0019ae2](https://github.com/BitWise-0x/homebridge-blink-security/commit/0019ae21b838fa397b50f51811820cbc936f1f05))

## [1.12.0-beta.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0-beta.3...v1.12.0-beta.4) (2026-07-23)

### Bug Fixes

* **motion:** baseline first local storage manifest read to stop restart replays ([#56](https://github.com/BitWise-0x/homebridge-blink-security/issues/56)) ([86de291](https://github.com/BitWise-0x/homebridge-blink-security/commit/86de2911b9e58a7bd86ba247267bb6f961b4b054))

## [1.12.0-beta.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0-beta.2...v1.12.0-beta.3) (2026-07-23)

### Bug Fixes

* **motion:** measure local storage clip freshness from discovery time ([#55](https://github.com/BitWise-0x/homebridge-blink-security/issues/55)) ([78cf404](https://github.com/BitWise-0x/homebridge-blink-security/commit/78cf4043a20ee508b963fc5afc0c1c8f810d8d8e))

## [1.12.0-beta.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.12.0-beta.1...v1.12.0-beta.2) (2026-07-22)

### Bug Fixes

* **motion:** make local storage manifest polling resilient to busy networks ([#55](https://github.com/BitWise-0x/homebridge-blink-security/issues/55)) ([5c370aa](https://github.com/BitWise-0x/homebridge-blink-security/commit/5c370aa8b0cc88aca869db3fb5618caad406c941))

## [1.12.0-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.11.2...v1.12.0-beta.1) (2026-07-22)

### Features

* **motion:** fall back to sync module local storage for motion events ([#55](https://github.com/BitWise-0x/homebridge-blink-security/issues/55)) ([c556181](https://github.com/BitWise-0x/homebridge-blink-security/commit/c5561810afa668b2bf05cf51640d5a1649b7cd05))

## [1.11.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.11.1...v1.11.2) (2026-06-26)

### Bug Fixes

* **camera:** route owl-family motion by owls-array membership ([#51](https://github.com/BitWise-0x/homebridge-blink-security/issues/51)) ([2d92d30](https://github.com/BitWise-0x/homebridge-blink-security/commit/2d92d302b4949e97a4410fbd8d6a84cb11c9cc50)), closes [#40](https://github.com/BitWise-0x/homebridge-blink-security/issues/40) [#40](https://github.com/BitWise-0x/homebridge-blink-security/issues/40)

## [1.11.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.11.0...v1.11.1) (2026-06-20)

### Bug Fixes

* **doorbell:** accept "button_press" source value for press detection ([886c5d5](https://github.com/BitWise-0x/homebridge-blink-security/commit/886c5d5a287dbab219e61c2735ebac21c8c3277d)), closes [#50](https://github.com/BitWise-0x/homebridge-blink-security/issues/50) — thanks [@pierre-marie-git](https://github.com/pierre-marie-git)

## [1.11.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.10.4...v1.11.0) (2026-06-19)

### Features

* **logs:** suppress additional routine logging ([#44](https://github.com/BitWise-0x/homebridge-blink-security/issues/44)) ([c003fa4](https://github.com/BitWise-0x/homebridge-blink-security/commit/c003fa4e419a98c6799e7fd30887971f1bca3d65))

## [1.10.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.10.3...v1.10.4) (2026-06-17)

### Bug Fixes

* **proxy:** omit TLS SNI for IP IMMI hosts to silence DEP0123 ([#45](https://github.com/BitWise-0x/homebridge-blink-security/issues/45)) ([6c24a04](https://github.com/BitWise-0x/homebridge-blink-security/commit/6c24a042a304ffe0d138894be52a900843fc74ad))

## [1.10.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.10.2...v1.10.3) (2026-06-10)

### Bug Fixes

* **auth:** treat Blink 202 signin responses as 2FA-required ([#43](https://github.com/BitWise-0x/homebridge-blink-security/issues/43)) ([9cbbed6](https://github.com/BitWise-0x/homebridge-blink-security/commit/9cbbed6617a8ffcb56516550a06dd935d09b9984)), closes [#41](https://github.com/BitWise-0x/homebridge-blink-security/issues/41)

## [1.10.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.10.1...v1.10.2) (2026-06-10)

### Bug Fixes

* **auth:** surface signin response detail on unexpected status ([9bf7b04](https://github.com/BitWise-0x/homebridge-blink-security/commit/9bf7b045231ec0e94a40da573cb9ece5c080b005)), closes [#41](https://github.com/BitWise-0x/homebridge-blink-security/issues/41)

## [1.10.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.10.0...v1.10.1) (2026-06-09)

### Bug Fixes

* **camera:** route "superior" floodlight motion to owl endpoint ([#40](https://github.com/BitWise-0x/homebridge-blink-security/issues/40)) ([494bb9a](https://github.com/BitWise-0x/homebridge-blink-security/commit/494bb9a6214aa41ae9ef27999aad8589f9b48c09))

## [1.10.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.9.1...v1.10.0) (2026-05-23)

### Features

* **logs:** use routineInfo for additional routine logging ([#37](https://github.com/BitWise-0x/homebridge-blink-security/issues/37)) ([fea8402](https://github.com/BitWise-0x/homebridge-blink-security/commit/fea840258e4cf3a795e43e71d13129a2b7a3e0e4))

### Bug Fixes

* **naming:** custom accessory names are reverting on plugin restart ([#36](https://github.com/BitWise-0x/homebridge-blink-security/issues/36)) ([d383627](https://github.com/BitWise-0x/homebridge-blink-security/commit/d383627bb9a30ed244d69904d8a00696ab598b12))

## [1.9.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.9.0...v1.9.1) (2026-05-16)

### Bug Fixes

* **schema:** set default for blink polling slider and update description ([c87b163](https://github.com/BitWise-0x/homebridge-blink-security/commit/c87b163eb23644d3ec8abc2296d769a736ca5142))

## [1.9.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.8.0...v1.9.0) (2026-05-16)

### Features

* **config:** add ability to hide cameras and doorbells ([#31](https://github.com/BitWise-0x/homebridge-blink-security/issues/31)) ([0455adf](https://github.com/BitWise-0x/homebridge-blink-security/commit/0455adf7ef1e2b2e98e2c3e1068ae708b1e00ac8))
* **config:** Blink refresh polling interval setting ([#32](https://github.com/BitWise-0x/homebridge-blink-security/issues/32)) ([68116f5](https://github.com/BitWise-0x/homebridge-blink-security/commit/68116f530ec9ac9e80a3fa5134b7f7a98d17a5b1))

## [1.8.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.7.1...v1.8.0) (2026-04-16)

### Features

* **logging:** add quiet mode to suppress routine log chatter ([303ca7c](https://github.com/BitWise-0x/homebridge-blink-security/commit/303ca7c544e59d5c57f2527531df84b757dff03b)), closes [#24](https://github.com/BitWise-0x/homebridge-blink-security/issues/24)

## [1.8.0-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.7.1...v1.8.0-beta.1) (2026-04-16)

### Features

* **logging:** add quiet mode to suppress routine log chatter ([303ca7c](https://github.com/BitWise-0x/homebridge-blink-security/commit/303ca7c544e59d5c57f2527531df84b757dff03b)), closes [#24](https://github.com/BitWise-0x/homebridge-blink-security/issues/24)

## [1.7.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.7.0...v1.7.1) (2026-04-15)

### Bug Fixes

* **streaming:** auto-recover Live View when camera audio is 0 channels ([1a163cd](https://github.com/BitWise-0x/homebridge-blink-security/commit/1a163cd7b72b0c75c3fe9f978afad15c1a898457))

## [1.7.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.6.1...v1.7.0) (2026-04-15)

### Features

* **streaming:** make Live View audio opt-in via enable-audio config ([c1cb6dd](https://github.com/BitWise-0x/homebridge-blink-security/commit/c1cb6ddfde0a4e8ef03e47ce94732d3f00e1e4b3))

## [1.6.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.6.0...v1.6.1) (2026-04-15)

### Bug Fixes

* **platform:** preserve original error as cause in 2FA throw ([1e7f752](https://github.com/BitWise-0x/homebridge-blink-security/commit/1e7f7520c4e7f76f3ee5d43b4ac0559b65399c4e))

## [1.6.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.5.0...v1.6.0) (2026-04-15)

### Features

* **accessories:** set ConfiguredName on services for HomeKit pairing ([fa30321](https://github.com/BitWise-0x/homebridge-blink-security/commit/fa30321d4ced6ba38de5e626c8317b10cf47a8b8))

### Bug Fixes

* **logs:** clarify thumbnail refresh logging to reflect actual cadence ([a8a9dd7](https://github.com/BitWise-0x/homebridge-blink-security/commit/a8a9dd7ef27be57416de3b045cd71df0d6760874)), closes [#20](https://github.com/BitWise-0x/homebridge-blink-security/issues/20)

## [1.6.0-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.5.1-beta.1...v1.6.0-beta.1) (2026-04-15)

### Features

* **accessories:** set ConfiguredName on services for HomeKit pairing ([fa30321](https://github.com/BitWise-0x/homebridge-blink-security/commit/fa30321d4ced6ba38de5e626c8317b10cf47a8b8))

## [1.5.1-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.5.0...v1.5.1-beta.1) (2026-04-14)

### Bug Fixes

* **logs:** clarify thumbnail refresh logging to reflect actual cadence ([a8a9dd7](https://github.com/BitWise-0x/homebridge-blink-security/commit/a8a9dd7ef27be57416de3b045cd71df0d6760874)), closes [#20](https://github.com/BitWise-0x/homebridge-blink-security/issues/20)

## [1.5.0-beta.5](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.5.0-beta.4...v1.5.0-beta.5) (2026-04-14)

### Bug Fixes

* **streaming:** warn when camera reports 0-channel audio metadata ([1d56815](https://github.com/BitWise-0x/homebridge-blink-security/commit/1d56815d0b312cfc0544e88d42be7768d081bbd8)), closes [#18](https://github.com/BitWise-0x/homebridge-blink-security/issues/18)

## [1.5.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.4.3...v1.5.0) (2026-04-14)

### Features

* **streaming:** added audio support ([12a5a28](https://github.com/BitWise-0x/homebridge-blink-security/commit/12a5a28713c854d441d82205330b69947aff647b))
* **streaming:** enable one-way audio for IMMI cameras ([866b6f2](https://github.com/BitWise-0x/homebridge-blink-security/commit/866b6f2598968686b8a6e8545a05803e57adf8a4))

### Bug Fixes

* **streaming:** guard against dead IMMI tunnel before stdin pipe ([3479c64](https://github.com/BitWise-0x/homebridge-blink-security/commit/3479c64a7b7fb21b6c8945f94b62d6455f16ee0c))
* **streaming:** raise ffmpeg stderr logging to info for diagnostic visibility ([284b955](https://github.com/BitWise-0x/homebridge-blink-security/commit/284b955d0ecd60e041708181ead14a8e14253ac6)), closes [#18](https://github.com/BitWise-0x/homebridge-blink-security/issues/18)
* **streaming:** raise IMMI ffmpeg loglevel to info for audio diagnostics ([381a2a6](https://github.com/BitWise-0x/homebridge-blink-security/commit/381a2a6c3c1ac2fa35a9f2aeb8b1bc9af48115fc))
* **streaming:** warn when camera reports 0-channel audio metadata ([1d56815](https://github.com/BitWise-0x/homebridge-blink-security/commit/1d56815d0b312cfc0544e88d42be7768d081bbd8)), closes [#18](https://github.com/BitWise-0x/homebridge-blink-security/issues/18)

## [1.5.0-beta.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.5.0-beta.3...v1.5.0-beta.4) (2026-04-13)

### Bug Fixes

* **streaming:** raise ffmpeg stderr logging to info for diagnostic visibility ([284b955](https://github.com/BitWise-0x/homebridge-blink-security/commit/284b955d0ecd60e041708181ead14a8e14253ac6)), closes [#18](https://github.com/BitWise-0x/homebridge-blink-security/issues/18)

## [1.5.0-beta.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.5.0-beta.2...v1.5.0-beta.3) (2026-04-13)

### Bug Fixes

* **streaming:** raise IMMI ffmpeg loglevel to info for audio diagnostics ([381a2a6](https://github.com/BitWise-0x/homebridge-blink-security/commit/381a2a6c3c1ac2fa35a9f2aeb8b1bc9af48115fc))

## [1.5.0-beta.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.5.0-beta.1...v1.5.0-beta.2) (2026-04-13)

### Bug Fixes

* **streaming:** guard against dead IMMI tunnel before stdin pipe ([3479c64](https://github.com/BitWise-0x/homebridge-blink-security/commit/3479c64a7b7fb21b6c8945f94b62d6455f16ee0c))

## [1.5.0-beta.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.4.3...v1.5.0-beta.1) (2026-04-13)

### Features

* **streaming:** enable one-way audio for IMMI cameras ([866b6f2](https://github.com/BitWise-0x/homebridge-blink-security/commit/866b6f2598968686b8a6e8545a05803e57adf8a4))

## [1.4.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.4.2...v1.4.3) (2026-04-13)

### Bug Fixes

* **streaming:** eliminate probe delay blocking HomeKit video delivery ([a6a078d](https://github.com/BitWise-0x/homebridge-blink-security/commit/a6a078d406d376c6893e6fd02d90e69150634253)), closes [#18](https://github.com/BitWise-0x/homebridge-blink-security/issues/18)

## [1.4.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.4.1...v1.4.2) (2026-04-13)

### Bug Fixes

* **streaming:** make audio mapping optional, increase probe window, defer TLS piping ([e654bab](https://github.com/BitWise-0x/homebridge-blink-security/commit/e654babf0f6358604bd71f587a557b0e89d90365)), closes [#18](https://github.com/BitWise-0x/homebridge-blink-security/issues/18)

## [1.4.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.4.0...v1.4.1) (2026-04-12)

### Bug Fixes

* **streaming:** remove localrtcpport, increase audio probe, guard output-side retries ([fcbe360](https://github.com/BitWise-0x/homebridge-blink-security/commit/fcbe36066aaaf3af89fac920abccec985dc5f966)), closes [#18](https://github.com/BitWise-0x/homebridge-blink-security/issues/18)

## [1.4.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.3.0...v1.4.0) (2026-04-12)

### Features

* **streaming:** add IMMI retry logic, ffmpeg resilience, and v4 homescreen discovery ([e835c55](https://github.com/BitWise-0x/homebridge-blink-security/commit/e835c55281265a38892b41992f7bd0d1619d9c46))

## [1.3.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.2.9...v1.3.0) (2026-04-10)

### Features

* **api:** upgrade liveview endpoints to match official Blink app and add lv_save control ([cec89e3](https://github.com/BitWise-0x/homebridge-blink-security/commit/cec89e33161e9b29c5c57d0754a2a72374dfdb08))

## [1.2.9](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.2.8...v1.2.9) (2026-04-01)

### Reverts

* Revert "chore(release): 1.2.8 [skip ci]" ([fe50736](https://github.com/BitWise-0x/homebridge-blink-security/commit/fe50736cce734f8e5994bdbec055efbc2da1387f))
* Revert "fix(thumbnails): serialize thumbnail commands per sync module" ([09f044a](https://github.com/BitWise-0x/homebridge-blink-security/commit/09f044a51ced197721c0575d9934f1cfe8e7427d))

## [1.2.7](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.2.6...v1.2.7) (2026-04-01)

### Bug Fixes

* **thumbnails:** clear cache after stream ends regardless of refresh result ([45d9c3f](https://github.com/BitWise-0x/homebridge-blink-security/commit/45d9c3f8d224f6bc7a9aa20b7c8b15c76f1965aa))

## [1.2.6](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.2.5...v1.2.6) (2026-03-31)

### Bug Fixes

* **deps:** migrate camera-utils import from CJS require to ESM ([6256ea8](https://github.com/BitWise-0x/homebridge-blink-security/commit/6256ea8ca7abfc177fac39e3f9aeaa3f6a75f182))

## [1.2.5](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.2.4...v1.2.5) (2026-03-29)

### Bug Fixes

* **deps:** update minor and patch dependencies ([668728d](https://github.com/BitWise-0x/homebridge-blink-security/commit/668728da72907b33a214ea75b30c79f38fe9dea5))

## [1.2.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.2.3...v1.2.4) (2026-03-19)

### Bug Fixes

* **doorbell:** repopulate thumbnail from recent media after 404 clearance ([e05aee2](https://github.com/BitWise-0x/homebridge-blink-security/commit/e05aee263bf8e46a2ef745b61c435bbb52ec5947))

## [1.2.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.2.2...v1.2.3) (2026-03-19)

### Bug Fixes

* **doorbell:** resolve false press events and stale thumbnail 404s ([ec00a04](https://github.com/BitWise-0x/homebridge-blink-security/commit/ec00a042273309cb658809863e3548be6535ac9d))

## [1.2.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.2.1...v1.2.2) (2026-03-19)

### Bug Fixes

* **discovery:** synthesize doorbell data with guaranteed id and network_id ([a259cec](https://github.com/BitWise-0x/homebridge-blink-security/commit/a259cec916969241cd1e5a9d52ce3c839b49c1ae))

## [1.2.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.2.0...v1.2.1) (2026-03-19)

### Bug Fixes

* **discovery:** fallback doorbell detection via recent media for missing doorbell_buttons ([a6f1cea](https://github.com/BitWise-0x/homebridge-blink-security/commit/a6f1cea5e67def8b2892ecced1e60a21315cc41f))

## [1.2.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.1.9...v1.2.0) (2026-03-06)

### Features

* **certification:** add verified by Homebridge badge to README ([8e719ba](https://github.com/BitWise-0x/homebridge-blink-security/commit/8e719ba3cfe16096785dff5308951aa2bdc69662))

## [1.1.9](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.1.8...v1.1.9) (2026-03-04)

### Bug Fixes

* refresh thumbnail after live view for all cameras and resolve lint warnings ([1ce02bf](https://github.com/BitWise-0x/homebridge-blink-security/commit/1ce02bf6c756efd13066f12fedb14adb04b358ca))

## [1.1.8](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.1.7...v1.1.8) (2026-03-04)

### Bug Fixes

* use RTSP-to-MPEGTS proxy with re-encoding for Blink XT live view ([e1eb6d7](https://github.com/BitWise-0x/homebridge-blink-security/commit/e1eb6d7d4344f2949e2abe09cd5cc652b94a3a6b))

## [1.1.7](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.1.6...v1.1.7) (2026-03-03)

### Bug Fixes

* correct CSeq tracking and TLS race condition in RTSP proxy ([dd2a31c](https://github.com/BitWise-0x/homebridge-blink-security/commit/dd2a31cc3cfc8f632e56aedb7943091903926c14))

## [1.1.6](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.1.5...v1.1.6) (2026-03-03)

### Bug Fixes

* use CSeq-correcting TLS proxy for RTSP live view streams ([331ddb1](https://github.com/BitWise-0x/homebridge-blink-security/commit/331ddb1606c901d8455a304fa037a9a545429c5b))

## [1.1.5](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.1.4...v1.1.5) (2026-03-03)

### Bug Fixes

* pass RTSPS URL directly to ffmpeg instead of TLS proxy ([86db4e8](https://github.com/BitWise-0x/homebridge-blink-security/commit/86db4e8c00b47dfb48bd184761fc5dedf4771cbd))

## [1.1.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.1.3...v1.1.4) (2026-03-03)

### Bug Fixes

* remove RTSP response rewriting that corrupted stream negotiation ([f44d07d](https://github.com/BitWise-0x/homebridge-blink-security/commit/f44d07d851f1251d4f2f6c1df2443076fdaf2986))

## [1.1.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.1.2...v1.1.3) (2026-03-03)

### Bug Fixes

* handle RTSP TCP interleaved frames in TLS proxy ([af44b55](https://github.com/BitWise-0x/homebridge-blink-security/commit/af44b55306a99cdaf74c021152dfc8bfda291ac9))

## [1.1.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.1.1...v1.1.2) (2026-03-03)

### Bug Fixes

* use TCP transport for RTSP streams ([eaff233](https://github.com/BitWise-0x/homebridge-blink-security/commit/eaff233ca7c2b8c919607139758311740a3aa35a))

## [1.1.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.1.0...v1.1.1) (2026-03-03)

### Bug Fixes

* move RTSP user_agent before -i input flag ([6bf1319](https://github.com/BitWise-0x/homebridge-blink-security/commit/6bf13196c0454f2f66a0265da8242eac6d4990c0))

## [1.1.0](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.0.4...v1.1.0) (2026-03-03)

### Features

* add audio streaming, fix XT liveview, improve retry timing ([da264a1](https://github.com/BitWise-0x/homebridge-blink-security/commit/da264a1f45582467b759b71386840481f4f4aacb))

## [1.0.4](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.0.3...v1.0.4) (2026-03-01)

### Bug Fixes

* refresh thumbnail after live stream ends ([6b9f401](https://github.com/BitWise-0x/homebridge-blink-security/commit/6b9f40168b3bccba40bbf48a116d0073710d1449))

## [1.0.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.0.2...v1.0.3) (2026-03-01)

### Bug Fixes

* mark username and password as required in config schema ([f33e837](https://github.com/BitWise-0x/homebridge-blink-security/commit/f33e8374ecfdbed3100fce0a78c6efd7915e5c17))

## [1.0.3](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.0.2...v1.0.3) (2026-03-01)

### Bug Fixes

* mark username and password as required in config schema ([f33e837](https://github.com/BitWise-0x/homebridge-blink-security/commit/f33e8374ecfdbed3100fce0a78c6efd7915e5c17))

## [1.0.2](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.0.1...v1.0.2) (2026-02-28)

### Bug Fixes

* wrong screenshot ([48a3973](https://github.com/BitWise-0x/homebridge-blink-security/commit/48a39736322529fdff7ee5e17fd44506328f39cf))

## [1.0.1](https://github.com/BitWise-0x/homebridge-blink-security/compare/v1.0.0...v1.0.1) (2026-02-28)

### Bug Fixes

* enable liveview by default in config schema ([ddbcfb5](https://github.com/BitWise-0x/homebridge-blink-security/commit/ddbcfb5b34454c5488e379f049698ec4a10489ab))

## 1.0.0 (2026-02-27)

### Features

* initial public release ([249c381](https://github.com/BitWise-0x/homebridge-blink-security/commit/249c3811cdc67ee25dfc84a1335af216cbfa427a))
