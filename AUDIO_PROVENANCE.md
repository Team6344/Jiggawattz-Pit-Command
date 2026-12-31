# Alert audio provenance

Reviewed 2026-12-22 by the Team 6344 Jiggawattz Pit Command project.

## Inherited recordings

The PitBeacon repository includes the GPL v3 text. However, the source
history does not identify the origin, creator, or individual asset license
for the following recordings, and the files contain no identifying audio
metadata. The original author’s public [project announcement](https://www.chiefdelphi.com/t/introducing-pitbeacon/521433)
describes the alarm feature but does not identify the recordings or their
redistribution permissions.

| Original asset | Upstream first-add commit | Original SHA-256 |
| --- | --- | --- |
| alarm1.mp3 | [5d88596 (2026-05-28)](https://github.com/NateRodAlv/PitBeacon/commit/5d885969adf4879aef96df94a6242b30bfe70c44) | d545b67d8cf1a702919ea1def4e6d80054558e8db2bff95c33955b70e9c205ee |
| alarm2.mp3 | [f759dde (2026-05-28)](https://github.com/NateRodAlv/PitBeacon/commit/f759ddef8f9e82bdb204062ebbea75b824cba6b1) | 4369f185078db4fab3c7aa99b8847b137842d5327cb246fe893a8de8ccb354b8 |
| alarm3.mp3 | Same | d6a99e9d0721b7404b351ab5faff4ab3b79a061e3c383983640e007a81ae264f |
| beep.mp3 | Same | 6770f799446c5d72e878c77f405b3e7a095ff8a3c3cd057a038e822076181df3 |

This is an absence of evidence of specific rights, not a determination
that the original authors violated a license. The files were removed from
the current application source and will not be included in future builds.

## Original replacements

`src/core/alertTones.js` defines four original electronic alert patterns
synthesized at runtime. The preferred form for editing is the code and
frequency/duration arrays, and these are part of the corresponding source.
The output is mono 16-bit PCM WAV at 22,050 Hz. A short attack/release and
bounded amplitude avoid sharp transitions. No samples, recordings, music
or copyrighted film effects are included. No third-party audio library
or remote audio resource is needed.

The generator and its generated alert sounds are distributed under
GPL-3.0-only with the project, without warranty. See [LICENSE](LICENSE).
The existing `alarm1`, `alarm2`, `alarm3`, and `beep` preset IDs are unchanged
so saved preferences and custom cards keep working. Their sounds are new.
