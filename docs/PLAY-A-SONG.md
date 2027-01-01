# Make a song playable (guide for coding agents)

Someone has told you a song they want to play on guitar. Turn it into a FretFlow
song file, check it, and open it in the practice view on their computer. They may
not read music, so make the musical decisions yourself and explain them in plain words,
in the language they write in.

Commands are written as `node cli/fretflow.mjs`, run from the root of this repository. If you have
the FretFlow plugin instead, `cli/fretflow.mjs` is in the plugin's folder: give its full path, from
wherever you are. Songs are then kept in `FretFlow/songs` in the player's home folder.

## 1. Get ready

```sh
node cli/fretflow.mjs doctor
```

It needs Node.js 22.18 or newer. Nothing else has to be installed to write a song and open it on
www.fretflow.io. No account or API key of ours is involved.

## 2. Settle what to make

Start from what they said. Do not interview them; pick sensible defaults and say what you
picked.

| They want | Write |
| --- | --- |
| To sing along, or they are a beginner | Chords with `strum`, `ballad` or `pick`. Move the key with a capo so the shapes are open chords |
| To play the tune, or a "fingerstyle" version | Chords plus `melody`. The accompaniment fits itself around the tune |
| A riff, solo or exact part | `tab` for those bars |

Work out where the notes come from:

- **They have a recording.** Use it (step 3). It is the best source.
- **They have a chart or TAB.** Copy its chords and notes. Set `basis` to `score`.
- **Only a name.** Write what you know about the song, and search the web to check the key,
  tempo, form and chords if you can. Set `basis` to `knowledge`, and tell them it still needs
  checking against the record. If you do not really know the song, say so and ask for a
  recording or a chart. Never present a guess as the real part.

FretFlow does not download music. Do not fetch a recording from a video or streaming site
for them; ask for a file they already have.

## 3. Listen to a recording (optional)

```sh
node cli/fretflow.mjs listen "path/to/song.mp3" --from 0 --to 60
```

This runs on their computer only. If it is not installed, `setup audio` downloads several GB,
so ask before running it. The output lists each bar with its chords and strongest notes as
`name@beat`. Treat it as evidence, not as the answer:

- The tempo may be half or double, and bar 1 may be late. Rerun with `--bpm`, `--offset`
  (seconds) and `--beats` until chord changes land on beat 1. That reads the saved result
  again and takes no time.
- Notes include other instruments and overtones. Keep the ones that make sense with the chord
  and with what you know about the song.

Set `basis` to `recording`.

## 4. Write the song

```sh
node cli/fretflow.mjs new "Song title" --artist "Artist" --bpm 92 --key "G major"
```

Edit the file it creates; the command prints where it is. [SONG-FILE.md](SONG-FILE.md) describes the format, and
`examples/songs/` has a melody arrangement and a plain chord song.

What makes it good to play:

- One hand has to reach it. Stay in one position for a phrase; use open strings.
- Put the melody on the top strings, on or above the chord's highest note, with the bass
  string below it. Change the key or the capo before you accept an awkward stretch.
- Plain chord names get open shapes near the nut. For a player who wants to sit higher up the
  neck, give your own fingerings under `shapes`.
- Use the song's real form: intro, verse, chorus. A complete verse and chorus that work are
  better than a whole song that is half right.
- Match the rhythm to the style. Write your own pattern when the four built-in ones are too plain.
- Leave lyrics out of the file.

## 5. Check it

```sh
node cli/fretflow.mjs check song-title
node cli/fretflow.mjs tab song-title --tune
```

Fix every error. Fix the warnings too, unless the passage is meant to be hard. Then read the
TAB and the `tune` lines: compare the melody's note names and beats with what you know, bar
by bar. The checker finds impossible fingerings and bars that do not add up. It cannot hear a
wrong note.

## 6. Open it

```sh
node cli/fretflow.mjs send song-title
```

This opens the song in the classroom on www.fretflow.io, in their own browser, where they practise.
The song travels in the part of the address after `#`, which browsers do not send to a server. The
page only shows it until they press Save, which keeps it in "My practice": tell them so. If no page appears, for example because you run in a
sandbox, give them the file or the address that the command prints.

Then tell them, briefly: the key and capo, which chords they need, what is certain and what to check
by ear. When they ask for a change ("simpler", "add a fill here", "make that a ninth chord", "a bit
slower"), edit the file, run `check`, and `send` it again.

To practise without the internet, in a checkout of this repository only, run `setup` once (about a
minute) and then `open` instead of `send`. That page follows the file, so edits show up by
themselves. `node cli/fretflow.mjs stop` stops its server.

Songs stay in `songs/`, which git ignores. Do not commit or publish someone's songs:
an arrangement of a song under copyright is for their own practice.
