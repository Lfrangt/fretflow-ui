import type { GuitarMarker } from "./guitar-voicing.ts";
import { chartChord } from "./score-import.ts";
import { chordShape, OPEN_STRINGS, parseShape, shapeMarkers, type ChordShape, type Tuning } from "./song-shapes.ts";

/**
 * A song written by a person or their coding agent, one bar at a time.
 * docs/SONG-FILE.md is the reference for this format.
 */
export type SongBar = string | { chords?: string; tab?: string[]; melody?: string[]; pattern?: string };
export type SongSection = { name: string; repeat?: number; pattern?: string; bars: SongBar[] };
export type SongFile = {
  format: "fretflow-song/1"; title: string; artist?: string; bpm: number; meter?: string; key?: string;
  capo?: number; tuning?: Tuning; pattern?: string; basis?: string; notes?: string;
  shapes?: Record<string, string>; sections: SongSection[];
};

/** Frets are absolute (capo included). Beats are quarter notes from the start of the song. */
export type SongNote = { beat: number; end: number; string: number; fret: number; midi: number; melody?: boolean };
export type SongChord = { beat: number; end: number; label: string; section: string; bar: number; markers: GuitarMarker[] };
export type CompiledBar = { section: string; bar: number; beat: number; label: string };
export type CompiledSong = {
  title: string; artist: string; key: string; bpm: number; capo: number; tuning: Tuning; meter: string; barBeats: number; beats: number;
  basis: string; notes: string; bars: CompiledBar[]; chords: SongChord[]; tab: SongNote[];
};
export type SongProblem = { level: "error" | "warning"; where: string; message: string };
export type SongResult = { song: CompiledSong | null; problems: SongProblem[] };

export const MAX_BARS = 1000;
export const BASES = ["knowledge", "recording", "score", "user"];

// Our own accompaniment rhythms. Tokens split the bar evenly; see parsePattern.
export const PATTERNS: Record<string, Record<string, string>> = {
  strum: { "4/4": "D - D U - U D U", "3/4": "D - D U D U", "6/8": "D - D D U D", "2/4": "D - D U" },
  ballad: { "4/4": "B - D - B - D U", "3/4": "B - D - D -", "6/8": "B - D B - D", "2/4": "B - D -" },
  pick: { "4/4": "B 3 2 3 1 3 2 3", "3/4": "B 3 2 1 2 3", "6/8": "B 3 2 1 2 3", "2/4": "B 3 2 3" },
  whole: { "4/4": "D - - -", "3/4": "D - -", "6/8": "D - - - - -", "2/4": "D -" }
};

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
// Triplets written as 1.333 land on the same instant as 4/3.
const snap = (beat: number) => {
  const grid = Math.round(beat * 48) / 48;
  return Math.abs(grid - beat) < .004 ? grid : beat;
};

function parsePattern(text: string, meter: string) {
  const written = PATTERNS[text] ? PATTERNS[text][meter] : text;
  if (!written) throw new Error(`The "${text}" pattern has no ${meter} version. Write the pattern out, one token per equal step of the bar.`);
  const tokens = written.trim().split(/[\s|]+/);
  const bad = tokens.find(token => !/^(D|U|B|-|[1-6]{1,6})$/.test(token));
  if (bad) throw new Error(`"${bad}" is not a pattern token. Use D (strum down), U (strum up), B (bass string), - (let ring) or string numbers such as 3 or 12.`);
  if (tokens.length > 48) throw new Error("A pattern can have at most 48 steps per bar.");
  return tokens;
}

function strike(token: string, shape: ChordShape) {
  const sounding = shape.flatMap((fret, index) => fret < 0 ? [] : [6 - index]); // low to high
  if (token === "D") return sounding;
  if (token === "U") return sounding.slice(-3);
  if (token === "B") return [sounding[0]];
  // A picked string the shape mutes moves to its nearest sounding neighbour.
  return [...new Set([...token].map(digit => sounding.reduce((best, string) =>
    Math.abs(string - Number(digit)) < Math.abs(best - Number(digit)) ? string : best)))];
}

/** "2.5 3:0 2:1 ~1" is beat 2 and a half: string 3 open and string 2 fret 1, ringing one beat. */
function parseEvent(text: string, barBeats: number) {
  const [position, ...rest] = String(text).trim().split(/\s+/);
  const beat = snap(Number(position) - 1);
  if (!Number.isFinite(beat) || beat < 0 || beat >= barBeats) throw new Error(`"${text}" starts outside the bar. Beats count from 1 up to, but not including, ${barBeats + 1}.`);
  let length: number | null = null;
  const played: { string: number; fret: number }[] = [];
  for (const token of rest) {
    const sound = /^([1-6]):(\d{1,2})$/.exec(token), ring = /^~(\d*\.?\d+)$/.exec(token);
    if (sound) played.push({ string: Number(sound[1]), fret: Number(sound[2]) });
    else if (ring && Number(ring[1]) > 0) length = snap(Number(ring[1]));
    else throw new Error(`"${token}" in "${text}" is not a note. Write string:fret, such as 2:1, and an optional length such as ~1.5.`);
  }
  if (!played.length) throw new Error(`"${text}" has no notes. Write string:fret after the beat.`);
  if (new Set(played.map(note => note.string)).size !== played.length) throw new Error(`"${text}" plays one string twice at the same time.`);
  return { beat, length, played };
}

function parseBarChords(text: string, barBeats: number) {
  const tokens = text.replaceAll("|", " ").trim().split(/\s+/).filter(Boolean).map(token => {
    const [symbol, beats, ...extra] = token.split(":");
    if (extra.length || (beats !== undefined && !(Number(beats) > 0))) throw new Error(`"${token}" is not a chord with a length. Write C or C:2.`);
    let chord;
    try { chord = chartChord(symbol); } catch { throw new Error(`"${symbol}" is not a chord name.`); }
    return { chord, beats: beats === undefined ? null : Number(beats) };
  });
  const timed = tokens.filter(token => token.beats !== null).length;
  if (timed && timed !== tokens.length) throw new Error("Give every chord in the bar a length, or none of them.");
  const chords = tokens.map(token => ({ chord: token.chord, beats: token.beats ?? barBeats / tokens.length }));
  const total = chords.reduce((sum, chord) => sum + chord.beats, 0);
  if (tokens.length && Math.abs(total - barBeats) > .01) throw new Error(`The chord lengths add up to ${total} beats; this bar has ${barBeats}.`);
  return chords;
}

/** What one fretting hand has to hold at an instant, or null when it is comfortable. */
export function handProblem(notes: { string: number; fret: number }[], capo = 0): string | null {
  const fretted = notes.filter(note => note.fret > capo).map(note => note.fret);
  if (!fretted.length) return null;
  const low = Math.min(...fretted), span = Math.max(...fretted) - low;
  // Frets are wide near the nut and narrower higher up.
  if (span > (low - capo >= 7 ? 5 : low - capo >= 3 ? 4 : 3)) return `a stretch from fret ${low - capo} to fret ${low + span - capo}`;
  const fingers = 1 + fretted.filter(fret => fret > low).length;
  const openInside = notes.some(note => note.fret === capo) && fretted.filter(fret => fret === low).length > 1;
  const needed = openInside ? fretted.length : fingers;
  return needed > 4 ? `${needed} fingers at once` : null;
}

function ringOut(notes: SongNote[]) {
  const byString = new Map<number, SongNote>();
  for (const note of notes) {
    const earlier = byString.get(note.string);
    if (earlier && earlier.end > note.beat) earlier.end = note.beat;
    byString.set(note.string, note);
  }
}

export function compileSong(input: unknown): SongResult {
  const problems: SongProblem[] = [];
  const report = (level: SongProblem["level"], where: string, message: string) => { problems.push({ level, where, message }); };
  const attempt = <T>(where: string, run: () => T): T | null => {
    try { return run(); } catch (error) { report("error", where, (error as Error).message); return null; }
  };
  const file = input as SongFile;
  if (!file || typeof file !== "object" || file.format !== "fretflow-song/1") {
    return { song: null, problems: [{ level: "error", where: "file", message: 'This is not a song file. It needs "format": "fretflow-song/1".' }] };
  }
  const title = typeof file.title === "string" ? file.title.trim().slice(0, 200) : "";
  if (!title) report("error", "title", "Give the song a title.");
  if (!Number.isFinite(file.bpm) || file.bpm < 30 || file.bpm > 240) report("error", "bpm", "bpm must be a number from 30 to 240 (quarter notes per minute).");
  const meter = file.meter ?? "4/4", time = /^(\d{1,2})\/(2|4|8|16)$/.exec(meter);
  if (!time || !Number(time[1]) || Number(time[1]) > 32) report("error", "meter", "Write a time signature such as 4/4, 3/4 or 6/8.");
  const barBeats = time ? Number(time[1]) * 4 / Number(time[2]) : 4;
  const capo = file.capo ?? 0;
  if (!Number.isInteger(capo) || capo < 0 || capo > 12) report("error", "capo", "capo must be a whole number from 0 to 12.");
  const tuning = file.tuning ?? "standard";
  if (!Object.hasOwn(OPEN_STRINGS, tuning)) report("error", "tuning", 'tuning must be "standard" or "drop-d".');
  if (file.basis !== undefined && !BASES.includes(file.basis)) report("error", "basis", `basis must be one of: ${BASES.join(", ")}.`);
  if (file.key !== undefined && !/^[A-G][#b]?( (major|minor))?$/.test(file.key)) report("error", "key", 'Write the key as "G major" or "E minor", as the shapes are played (before the capo).');
  if (!Array.isArray(file.sections) || !file.sections.length) report("error", "sections", "Add at least one section with bars.");
  if (problems.length) return { song: null, problems };

  const open = OPEN_STRINGS[tuning];
  const written = new Map<string, ChordShape>();
  for (const [name, text] of Object.entries(file.shapes ?? {})) {
    const shape = attempt(`shapes.${name}`, () => ({ name: chartChord(name), shape: parseShape(text) }));
    if (shape) written.set(shape.name, shape.shape);
  }
  const shapes = new Map<string, ChordShape | null>();
  const shapeFor = (chord: string, where: string) => {
    if (!shapes.has(chord)) {
      const shape = written.get(chord) ?? chordShape(chord, tuning);
      shapes.set(chord, shape);
      if (!shape) report("error", where, `No fingering is known for ${chord}. Add one under "shapes", such as "${chord}": "x32010".`);
      else if (Math.max(...shape) + capo > 21) report("error", where, `The shape for ${chord} goes past fret 21.`);
      else {
        const hand = handProblem(shape.flatMap((fret, index) => fret < 0 ? [] : [{ string: 6 - index, fret }]));
        if (hand) report("warning", where, `The shape for ${chord} needs ${hand}.`);
      }
    }
    return shapes.get(chord) ?? null;
  };

  const bars: CompiledBar[] = [], chords: SongChord[] = [], tab: SongNote[] = [];
  let beat = 0, previousChord = "N.C.";
  for (const [sectionIndex, section] of file.sections.entries()) {
    const name = typeof section?.name === "string" && section.name.trim() ? section.name.trim() : `Section ${sectionIndex + 1}`;
    const repeat = section?.repeat ?? 1;
    if (!Array.isArray(section?.bars) || !section.bars.length) { report("error", name, "This section has no bars."); continue; }
    if (!Number.isInteger(repeat) || repeat < 1 || repeat > 64) { report("error", name, "repeat must be a whole number from 1 to 64."); continue; }
    if (bars.length + repeat * section.bars.length > MAX_BARS) { report("error", name, `The song is longer than ${MAX_BARS} bars.`); break; }
    for (let pass = 0; pass < repeat; pass++) for (const [index, raw] of section.bars.entries()) {
      const where = `${name}, bar ${index + 1}`, start = beat;
      // A repeated bar has the same problems as its first pass.
      const before = problems.length;
      const bar = typeof raw === "string" ? { chords: raw } : raw ?? {};
      bars.push({ section: name, bar: index + 1, beat: start, label: bar.chords ?? "" });
      const parsed = attempt(where, () => parseBarChords(bar.chords ?? "", barBeats));
      // A bar without chord names keeps the harmony that is already sounding.
      const harmony = parsed?.length ? parsed : [{ chord: previousChord, beats: barBeats }];
      const spans: { from: number; to: number; shape: ChordShape | null }[] = [];
      let from = 0;
      for (const { chord, beats } of harmony) {
        const shape = chord === "N.C." ? null : shapeFor(chord, where), to = near(from + beats, barBeats) ? barBeats : snap(from + beats);
        const last = chords.at(-1);
        if (!parsed?.length && last && last.label === chord) last.end = start + to;
        else chords.push({ beat: start + from, end: start + to, label: chord, section: name, bar: index + 1, markers: shape ? shapeMarkers(shape, chord, tuning, capo) : [] });
        spans.push({ from, to, shape }); from = to; previousChord = chord;
      }
      const events = (list: unknown, field: string) => {
        if (list === undefined) return [];
        if (!Array.isArray(list)) { report("error", where, `${field} must be a list such as ["1 3:0", "2.5 2:1"].`); return []; }
        return list.flatMap(item => attempt(where, () => parseEvent(item, barBeats)) ?? []);
      };
      const place = (list: ReturnType<typeof events>, melody: boolean) => {
        const notes = list.sort((a, b) => a.beat - b.beat).flatMap(event => event.played.map(({ string, fret }): SongNote => ({
          beat: start + event.beat, end: start + Math.min(barBeats, event.length === null ? barBeats : event.beat + event.length),
          string, fret: fret + capo, midi: open[6 - string] + fret + capo, ...(melody ? { melody } : {})
        })));
        for (const note of notes) if (note.fret > 21) report("error", where, `Fret ${note.fret - capo} is past the end of the neck${capo ? ` with the capo at ${capo}` : ""}.`);
        const seen = new Set<string>();
        for (const note of notes) {
          const id = `${note.beat}:${note.string}`;
          if (seen.has(id)) report("error", where, `String ${note.string} is played twice on beat ${note.beat - start + 1}.`);
          seen.add(id);
        }
        return notes;
      };
      const tune = place(events(bar.melody, "melody"), true);
      let accompaniment: SongNote[] = [];
      if (bar.tab !== undefined) {
        if (bar.pattern) report("warning", where, "This bar has both tab and pattern; the pattern is ignored.");
        accompaniment = place(events(bar.tab, "tab"), false);
      } else {
        const pattern = bar.pattern ?? section.pattern ?? file.pattern ?? "strum";
        const tokens = pattern === "none" ? [] : attempt(where, () => parsePattern(pattern, meter)) ?? [];
        const strums = tokens.includes("D");
        for (const span of spans) {
          if (!span.shape) continue;
          const hits = tokens.map((token, step) => ({ token, at: snap(step * barBeats / tokens.length) }))
            .filter(hit => hit.token !== "-" && hit.at >= span.from - 1e-6 && hit.at < span.to - 1e-6);
          // Every chord change is heard, wherever it falls in the pattern.
          if (tokens.length && !(hits[0] && near(hits[0].at, span.from))) hits.unshift({ token: strums ? "D" : "B", at: span.from });
          for (const [number, hit] of hits.entries()) {
            const strings = new Set(strike(hit.token, span.shape));
            if (!number && !strums) strings.add(strike("B", span.shape)[0]);
            for (const string of strings) {
              const fret = span.shape[6 - string] + capo;
              accompaniment.push({ beat: start + hit.at, end: start + span.to, string, fret, midi: open[6 - string] + fret });
            }
          }
        }
      }
      // The tune owns its string while it rings; the accompaniment plays around it.
      ringOut(tune);
      accompaniment = accompaniment.filter(note => !tune.some(lead => lead.string === note.string && note.beat >= lead.beat - 1e-6 && note.beat < lead.end - 1e-6));
      const notes = [...accompaniment, ...tune].sort((a, b) => a.beat - b.beat || b.string - a.string);
      ringOut(notes);
      if (bar.tab !== undefined || tune.length) {
        for (const at of new Set(notes.map(note => note.beat))) {
          const hand = handProblem(notes.filter(note => note.beat <= at && note.end > at), capo);
          if (hand) report("warning", where, `Beat ${Number((at - start + 1).toFixed(2))} needs ${hand}. Move a note to another string, or let the chord go sooner with ~.`);
        }
      }
      tab.push(...notes);
      if (pass) problems.length = before;
      beat += barBeats;
    }
  }
  if (!problems.some(problem => problem.level === "error") && !chords.some(chord => chord.label !== "N.C.") && !tab.length) report("error", "sections", "The song has no chords and no notes.");
  if (problems.some(problem => problem.level === "error")) return { song: null, problems };
  return { problems, song: {
    title, artist: typeof file.artist === "string" ? file.artist.trim().slice(0, 200) : "", key: file.key ?? "", bpm: file.bpm, capo, tuning, meter, barBeats, beats: beat,
    basis: file.basis ?? "", notes: typeof file.notes === "string" ? file.notes : "", bars, chords, tab
  } };
}

/** The same shape the practice view already plays for an analysed recording. */
export function songPerformance(song: CompiledSong) {
  const seconds = (beats: number) => beats * 60 / song.bpm;
  const duration = seconds(song.beats);
  return {
    mode: "both" as const, id: "", name: song.title, revision: 0, duration, clip_start: 0, warnings: [],
    key: { label: song.key, root: song.key ? 0 : null, mode: null },
    score_settings: { bpm: song.bpm, meter: song.barBeats === 3 ? "3/4" as const : "4/4" as const, offset: 0, capo: song.capo, tuning: song.tuning },
    // root only says "this is a chord"; a silent step is kept so the count stays right.
    chords: song.chords.map(chord => ({ start: seconds(chord.beat), end: seconds(chord.end), raw: chord.label, label: chord.label, root: 0, roman: "", function: "", edited: false, review: false })),
    notes: song.tab.map(note => ({ start: seconds(note.beat), end: seconds(note.end), midi: note.midi, string: note.string, fret: note.fret, name: "", activation: 1 }))
  };
}
