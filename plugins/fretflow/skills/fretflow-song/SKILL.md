---
name: fretflow-song
description: Turn a song someone names into guitar chords and TAB they can practise on www.fretflow.io. Use when they say which song they want to play, learn, transcribe or arrange on guitar, give a recording or chart to learn from, or ask to change a song made this way (扒谱, 编一首吉他谱).
---

The plugin's folder is two levels above the folder of this file. In it:

- `docs/PLAY-A-SONG.md` is the guide. Read it first and follow it.
- `docs/SONG-FILE.md` is the format of a song.
- `cli/fretflow.mjs` is the command the guide uses. Run it as `node "<plugin folder>/cli/fretflow.mjs"`,
  with the full path. It needs Node.js 22.18 or newer and no installation.

Do not write into the plugin's folder: every update replaces it. The command keeps songs in
`FretFlow/songs` in the player's home folder.
