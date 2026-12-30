import { voicingCandidates, type FretRange, type GuitarMarker } from "./guitar-voicing.ts";

/** Frets from string 6 to string 1, counted from the capo. -1 is a muted string. */
export type ChordShape = number[];
export const OPEN_STRINGS = { standard: [40, 45, 50, 55, 59, 64], "drop-d": [38, 45, 50, 55, 59, 64] } as const;
export type Tuning = keyof typeof OPEN_STRINGS;

// The first shapes a player learns. Barre chords come from the movable forms below.
export const OPEN_SHAPES: Record<string, string> = {
  C: "x32010", D: "xx0232", E: "022100", G: "320003", A: "x02220",
  Am: "x02210", Dm: "xx0231", Em: "022000",
  A7: "x02020", B7: "x21202", C7: "x32310", D7: "xx0212", E7: "020100", G7: "320001",
  Am7: "x02010", Dm7: "xx0211", Em7: "022030",
  Amaj7: "x02120", Cmaj7: "x32000", Dmaj7: "xx0222", Emaj7: "021100", Fmaj7: "xx3210", Gmaj7: "320002",
  Asus2: "x02200", Asus4: "x02230", Dsus2: "xx0230", Dsus4: "xx0233", Esus4: "022200", Gsus4: "330013",
  A7sus4: "x02030", D7sus4: "xx0213", E7sus4: "020200", Cadd9: "x32030", Gadd9: "300203", Fadd9: "xx3213",
  "D/F#": "200232", "D/A": "x00232", "G/B": "x20003", "G/D": "xx0003", "C/G": "332010", "C/E": "032010",
  "A/C#": "x42220", "A/E": "002220", "Am/G": "302210", "Am/E": "002210", "E/G#": "422100", "F/C": "x33211", "F/A": "x03211",
  "Em/D": "xx0000", "Em/G": "322000", "Dm/F": "1x0231", "Am/C": "x32210"
};
const E_FORMS: Record<string, string> = { "": "022100", m: "022000", "7": "020100", m7: "020000", maj7: "0x110x", sus4: "022200", "7sus4": "020200" };
const A_FORMS: Record<string, string> = { "": "x02220", m: "x02210", "7": "x02020", m7: "x02010", maj7: "x02120", sus2: "x02200", sus4: "x02230", "7sus4": "x02030" };
const PITCHES: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const INTERVALS = ["R", "b2", "2", "b3", "3", "4", "b5", "5", "#5", "6", "b7", "7"];

export function pitchClass(name: string) {
  return (PITCHES[name[0]] + (name[1] === "#" ? 1 : name[1] === "b" ? -1 : 0) + 12) % 12;
}

/** Reads "x32010", or "10-12-12-11-10-10" when a fret has two digits. */
export function parseShape(text: string): ChordShape {
  const parts = text.includes("-") ? text.trim().split("-") : [...text.trim()];
  if (parts.length !== 6 || !parts.every(part => /^(x|\d{1,2})$/i.test(part))) {
    throw new Error(`"${text}" is not a chord shape. Write six strings from low E to high E, such as "x32010" or "10-12-12-11-10-10".`);
  }
  const shape = parts.map(part => /x/i.test(part) ? -1 : Number(part));
  if (shape.every(fret => fret < 0)) throw new Error(`"${text}" mutes every string.`);
  return shape;
}

const move = (form: string, fret: number) => parseShape(form).map(value => value < 0 ? -1 : value + fret);

/** The easiest shape we know for a chord name, or null when the song must supply one. */
export function chordShape(chord: string, tuning: Tuning = "standard"): ChordShape | null {
  const shape = standardShape(chord);
  // Drop D lowers only the sixth string; two frets higher keeps its pitch.
  return shape && tuning === "drop-d" ? shape.map((fret, index) => index || fret < 0 ? fret : fret + 2) : shape;
}

function standardShape(chord: string): ChordShape | null {
  if (OPEN_SHAPES[chord]) return parseShape(OPEN_SHAPES[chord]);
  const match = /^([A-G][#b]?)([^/]*)$/.exec(chord);
  if (match) {
    const root = pitchClass(match[1]);
    const barres = [[E_FORMS, 4], [A_FORMS, 9]] as const;
    const movable = barres.flatMap(([forms, open]) => forms[match[2]] ? [{ form: forms[match[2]], fret: (root - open + 12) % 12 }] : []);
    movable.sort((a, b) => a.fret - b.fret);
    if (movable.length) return move(movable[0].form, movable[0].fret);
  }
  for (const range of [{ min: 0, max: 4 }, { min: 1, max: 7 }, { min: 3, max: 12 }]) {
    const found = voicingCandidates(chord, range)[0];
    if (!found) continue;
    const shape = Array(6).fill(-1);
    for (const marker of found) shape[6 - marker.string] = marker.fret;
    return shape;
  }
  return null;
}

/** Fretboard markers use absolute frets, so a capo moves every sounding string. */
export function shapeMarkers(shape: ChordShape, chord: string, tuning: Tuning, capo: number): GuitarMarker[] {
  const root = pitchClass(chord);
  return shape.flatMap((fret, index) => fret < 0 ? [] : [{
    string: 6 - index, fret: fret + capo, finger: 0,
    interval: INTERVALS[(OPEN_STRINGS[tuning][index] + fret - root + 120) % 12]
  }]).reverse();
}

/** Other fingerings for a chord in a song. The range counts from the capo; the result is absolute. */
export function songVoicings(chord: string, range: FretRange, capo: number, tuning: Tuning, seeds: GuitarMarker[] = []): GuitarMarker[][] {
  const last = 21 - capo;
  return voicingCandidates(chord, { min: Math.min(range.min, last), max: Math.min(range.max, last) }, seeds).flatMap(shape => {
    // Drop D lowers only the sixth string; two frets higher keeps its pitch.
    const placed = tuning === "drop-d" ? shape.map(marker => marker.string === 6 ? { ...marker, fret: marker.fret + 2, finger: 0 } : marker) : shape;
    const fretted = placed.filter(marker => marker.fret > 0).map(marker => marker.fret);
    if (Math.max(0, ...fretted) > last || Math.max(0, ...fretted) - Math.min(...fretted, 21) > 4) return [];
    return [capo ? placed.map(marker => ({ ...marker, fret: marker.fret + capo })) : placed];
  });
}

/** The sounding name of a chord whose name counts from the capo. */
export function soundingChord(chord: string, capo: number) {
  if (!capo || chord === "N.C.") return chord;
  const names = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
  return chord.replace(/^[A-G][#b]?|(?<=\/)[A-G][#b]?/g, name => names[(pitchClass(name) + capo) % 12]);
}
