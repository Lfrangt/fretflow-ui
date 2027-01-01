import type { CompiledSong, SongNote } from "./song-file.ts";

// Positions count in 48ths of a beat (a quarter note), the grid compileSong snaps to.
const BEAT = 48;
/** What can be written as one note, longest first: [ticks, alphaTex duration, effect]. */
const WRITTEN: [number, number, string][] = [
  ...[1, 2, 4, 8, 16, 32].flatMap((name): [number, number, string][] => {
    const ticks = BEAT * 4 / name;
    return [[ticks, name, ""], [ticks * 3 / 2, name, "d"], [ticks * 2 / 3, name, "tu 3"]];
  }), [3, 64, ""] as [number, number, string]
].filter(([ticks]) => Number.isInteger(ticks)).sort((a, b) => b[0] - a[0]);

/** The fewest written notes that last `ticks` together, or null when notation has none. */
function spell(ticks: number, known = new Map<number, typeof WRITTEN | null>()): typeof WRITTEN | null {
  if (!ticks) return [];
  if (!known.has(ticks)) {
    let best: typeof WRITTEN | null = null;
    for (const one of WRITTEN) {
      const rest = one[0] <= ticks ? spell(ticks - one[0], known) : null;
      if (rest && (!best || rest.length + 1 < best.length)) best = [one, ...rest];
    }
    known.set(ticks, best);
  }
  return known.get(ticks)!;
}

/** Keys no staff is written in, as the same key under its usual name. */
const KEYS: Record<"major" | "minor", Record<string, string>> = {
  major: { "D#": "Eb", "E#": "F", Fb: "E", "G#": "Ab", "A#": "Bb", "B#": "C" },
  minor: { Cb: "B", Db: "C#", "E#": "F", Fb: "E", Gb: "F#", "B#": "C" }
};

// The classroom takes in only plain words, 200 characters at most.
const quote = (text: string) => `"${text.replace(/[\s\u0000-\u001f]+/g, " ").replace(/["\\]/g, "'").replace(/</g, "‹").replace(/>/g, "›").trim().slice(0, 200)}"`;

/** The song as an alphaTex score: what www.fretflow.io opens. Frets count from the capo, as in the song file. */
export function songTex(song: CompiledSong) {
  const capo = song.capo, barTicks = Math.round(song.barBeats * BEAT);
  const shapes = new Map(song.chords.filter(chord => chord.markers.length).map(chord => [chord.label, chord.markers]));
  const lines = [
    `\\title ${quote(song.title)}`, ...(song.artist ? [`\\artist ${quote(song.artist)}`] : []), `\\tempo ${Number(song.bpm.toFixed(3))}`, ".",
    `\\track "Guitar"`, `\\staff {score tabs}`, `\\tuning (E4 B3 G3 D3 A2 ${song.tuning === "drop-d" ? "D2" : "E2"})`, ...(capo ? [`\\capo ${capo}`] : []), "\\instrument 24",
    ...[...shapes].map(([name, markers]) => `\\chord (${quote(name)} ${[1, 2, 3, 4, 5, 6].map(string => {
      const marker = markers.find(one => one.string === string);
      return marker ? marker.fret - capo : "x";
    }).join(" ")})`)
  ];
  let section = "", shown = "";
  const bars = song.bars.map((bar, index) => {
    const at = (beat: number) => Math.round((beat - bar.beat) * BEAT), inside = (beat: number) => beat >= bar.beat - 1e-6 && at(beat) < barTicks;
    const notes = song.tab.filter(note => inside(note.beat)).map(note => ({ ...note, from: at(note.beat), to: Math.min(barTicks, at(note.end)) }));
    const chords = song.chords.filter(chord => inside(chord.beat));
    const sounding = (tick: number) => notes.filter(note => note.from <= tick && note.to > tick);
    const places = new Set([0, ...notes.map(note => note.from), ...chords.map(chord => at(chord.beat))]);
    for (const note of notes) if (note.to < barTicks && !sounding(note.to).length) places.add(note.to);
    // A place no written note can reach moves to the nearest triplet or 32nd.
    let marks = [...places].sort((a, b) => a - b), move = (tick: number) => tick;
    if (marks.some((tick, i) => !spell((marks[i + 1] ?? barTicks) - tick))) {
      move = tick => [3, 4].map(step => Math.round(tick / step) * step).sort((a, b) => Math.abs(a - tick) - Math.abs(b - tick))[0];
      const near = [...new Set(marks.map(move))].filter(tick => tick < barTicks);
      if (near.some((tick, i) => !spell((near[i + 1] ?? barTicks) - tick))) move = tick => Math.round(tick / 6) * 6;
      marks = [...new Set(marks.map(move))].filter(tick => tick < barTicks);
    }
    const written = marks.flatMap((tick, i) => {
      const struck = new Map<number, SongNote & { to: number }>();
      for (const note of notes) if (Math.min(move(note.from), marks.at(-1)!) === tick) struck.set(note.string, note);
      const held = sounding(tick).filter(note => move(note.from) < tick);
      const chord = chords.findLast(one => Math.min(move(at(one.beat)), marks.at(-1)!) === tick);
      const name = chord && chord.label !== shown && shapes.has(chord.label) ? [`ch ${quote(chord.label)}`] : [];
      if (chord) shown = chord.label;
      const until = marks[i + 1] ?? barTicks;
      return spell(until - tick)!.map(([, duration, effect], part) => {
        const fresh = part ? [] : [...struck.values()];
        const ties = fresh.length ? [] : part && struck.size ? [...struck.values()] : held;
        const sounds = [...fresh.map(note => `${note.fret - capo}.${note.string}${note.to > until ? "{lr}" : ""}`), ...ties.map(note => `-.${note.string}`)];
        const effects = [effect, ...(part ? [] : name)].filter(Boolean).join(" ");
        return `${sounds.length > 1 ? `(${sounds.join(" ")})` : sounds[0] ?? "r"}.${duration}${effects ? `{${effects}}` : ""}`;
      });
    });
    const head = [];
    if (!index) {
      const [, root, mode] = /^([A-G][#b]?)(?: (major|minor))?$/.exec(song.key) ?? [], scale = mode === "minor" ? "minor" : "major";
      head.push(`\\ts (${song.meter.replace("/", " ")})`);
      if (root) head.push(`\\ks ${KEYS[scale][root] ?? root}${scale === "minor" ? "minor" : ""}`);
    }
    if (bar.section !== section || bar.bar === 1) head.push(`\\section ${quote(bar.section)}`);
    section = bar.section;
    return [...head, written.join(" ")].join("\n");
  });
  return [...lines, bars.join(" |\n")].join("\n") + "\n";
}
