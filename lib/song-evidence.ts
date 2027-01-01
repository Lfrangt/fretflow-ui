import { noteName } from "./song-tab.ts";

type Analysis = {
  duration: number; clip_start?: number; key?: { label: string }; tempo?: { bpm: number | null };
  chords: { start: number; end: number; label: string; root: number | null; review?: boolean }[];
  notes: { start: number; end: number; midi: number; activation: number; excluded?: boolean }[];
};

type EvidenceOptions = { bpm?: number; barBeats?: number; offset?: number };

/** Reads the command-line values. A bar grid needs a real tempo and at least one beat per bar. */
export function evidenceOptions(values: { bpm?: string; beats?: string; offset?: string }): EvidenceOptions {
  const number = (name: "bpm" | "beats" | "offset", min: number, max: number) => {
    const text = values[name];
    if (text === undefined) return undefined;
    const value = text.trim() ? Number(text) : NaN;
    if (!(value >= min && value <= max)) throw new Error(`--${name} must be a number from ${min} to ${max}.`);
    return value;
  };
  return { bpm: number("bpm", 30, 240), barBeats: number("beats", 1, 32), offset: number("offset", 0, 86400) };
}

/** What the local analysis heard, on a bar grid a person or an agent can read. */
export function evidenceText(result: Analysis, options: EvidenceOptions = {}) {
  const bpm = options.bpm ?? result.tempo?.bpm ?? 120, barBeats = options.barBeats ?? 4;
  const chords = result.chords.filter(chord => chord.root !== null);
  const offset = options.offset ?? chords[0]?.start ?? 0;
  const beatSeconds = 60 / bpm, barSeconds = beatSeconds * barBeats;
  const count = Math.max(1, Math.ceil((result.duration - offset - .05) / barSeconds));
  const key = result.key?.label.replace("大调", "major").replace("小调", "minor") ?? "unknown";
  const position = (time: number, start: number) => String(Number(((time - start) / beatSeconds + 1).toFixed(2)));
  const lines = [
    `Tempo ${options.bpm ? "" : "about "}${Number(bpm.toFixed(1))} BPM, ${barBeats} beats per bar, bar 1 starts at ${offset.toFixed(2)} s, estimated key ${key}.`,
    "Estimates from a model. Tempo can be half or double, bar 1 can be late, and notes include other instruments.", ""
  ];
  for (let bar = 0; bar < count; bar++) {
    const start = offset + bar * barSeconds, end = start + barSeconds;
    const harmony = chords.filter(chord => Math.min(end, chord.end) - Math.max(start, chord.start) > beatSeconds * .3)
      .map(chord => `${chord.label}${chord.review ? "?" : ""}@${position(Math.max(start, chord.start), start)}`);
    const heard = result.notes.filter(note => !note.excluded && note.start >= start - .03 && note.start < end - .03);
    // Quiet detections are mostly overtones; the strongest dozen carry the bar.
    const strong = [...heard].sort((a, b) => b.activation - a.activation).slice(0, 12).sort((a, b) => a.start - b.start || a.midi - b.midi);
    lines.push(`${String(bar + 1).padStart(3)}  ${harmony.join(" ") || "-"}`);
    if (strong.length) lines.push(`     ${strong.map(note => `${noteName(note.midi)}@${position(Math.max(note.start, start), start)}`).join(" ")}`);
  }
  return lines.join("\n") + "\n";
}
