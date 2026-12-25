# Song file format

A song is one JSON file in `songs/`. `node cli/fretflow.mjs check <song>` explains any mistake
by section and bar.

```json
{
  "format": "fretflow-song/1",
  "title": "My song",
  "artist": "Me",
  "bpm": 92,
  "meter": "4/4",
  "key": "G major",
  "capo": 2,
  "basis": "user",
  "notes": "Second verse is quieter.",
  "pattern": "ballad",
  "shapes": { "Cadd9": "x32033" },
  "sections": [
    { "name": "Verse", "repeat": 2, "bars": ["G", "D/F#", "Em:3 D:1", "Cadd9"] },
    { "name": "Chorus", "pattern": "B - 3 2 1 2 3 2", "bars": [
      { "chords": "G", "melody": ["1 2:3 ~1.5", "2.5 2:0 ~0.5", "3 1:3 ~2"] },
      { "chords": "D", "tab": ["1 4:0 1:2", "2 3:2", "3 2:3", "4 3:2"] }
    ] }
  ]
}
```

## Song

| Field | Meaning |
| --- | --- |
| `format`, `title`, `bpm`, `sections` | Required. `bpm` counts quarter notes, 30 to 240 |
| `meter` | `4/4` unless given. `6/8` has 3 beats in this file, because a beat is always a quarter note |
| `key` | `G major` or `E minor`, as the shapes are played, before the capo |
| `capo` | 0 to 12. Chord names, shapes and frets all count from the capo, as in printed charts |
| `tuning` | `standard` or `drop-d` |
| `basis` | Where the notes came from: `knowledge`, `recording`, `score` or `user`. `knowledge` shows a reminder to check by ear |
| `notes` | Free text for whoever opens the file next |
| `shapes` | Your fingering for a chord name, low E to high E: `x32010`, or `10-12-12-11-10-10` |

## Bars

A bar is a string of chord names, or an object when it needs more.

- `"C"` lasts the whole bar. `"C G"` splits it evenly. `"C:3 G:1"` gives lengths, which must fill
  the bar. `N.C.` is silence.
- A bar without chords keeps the last chord sounding.
- `repeat` on a section plays it again. Nothing else repeats.

An object can have:

- `chords`: the same text as above.
- `pattern`: the accompaniment for this bar. A section or the song can set it too; the closest one wins.
- `melody`: a tune on top. While a tune note rings, the accompaniment leaves its string alone.
- `tab`: the exact notes of the bar, instead of a pattern.

## Notes

`"2.5 2:1 3:0 ~1"` means: on beat 2 and a half, play string 2 fret 1 and string 3 open, and let them
ring for one beat.

- Beats count from 1, so a 4/4 bar runs from 1 up to 5. Triplets are `1.333` and `1.667`.
- Strings count from 1 (high E) to 6 (low E).
- Without `~`, a note rings until its string is played again or the bar ends. Notes do not ring
  across a bar line.

## Patterns

`strum`, `ballad`, `pick`, `whole` and `none` are built in for 4/4, 3/4, 6/8 and 2/4. To write your
own, split the bar into equal steps separated by spaces: 8 tokens are eighth notes in 4/4, 16 are
sixteenths, 12 are triplets.

| Token | Plays |
| --- | --- |
| `D` | The whole chord, strummed down |
| `U` | The top three strings, strummed up |
| `B` | The lowest string of the chord |
| `3`, `12` | Those strings, plucked together. A muted string moves to its nearest neighbour |
| `-` | Nothing new; the chord rings on |

Every chord change is played even when the pattern rests there.
