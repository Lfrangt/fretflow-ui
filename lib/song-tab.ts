import type { CompiledSong } from "./song-file.ts";

const NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
export const noteName = (midi: number) => NAMES[midi % 12] + (Math.floor(midi / 12) - 1);

/** Plain-text TAB. Frets count from the capo, as printed TAB does. */
export function textTab(song: CompiledSong, width = 100, tune = false) {
  const strings = ["e", "B", "G", "D", "A", song.tuning === "drop-d" ? "D" : "E"];
  const blocks = song.bars.map((bar, index) => {
    const end = bar.beat + song.barBeats;
    const notes = song.tab.filter(note => note.beat >= bar.beat && note.beat < end);
    const chords = song.chords.filter(chord => chord.beat >= bar.beat && chord.beat < end);
    const onsets = [...notes, ...chords].map(item => item.beat - bar.beat);
    const perBeat = [1, 2, 3, 4, 6, 8, 12].find(steps => onsets.every(at => Math.abs(at * steps - Math.round(at * steps)) < .02)) ?? 12;
    const steps = Math.max(1, Math.round(song.barBeats * perBeat));
    const column = Array(steps).fill(2);
    const step = (beat: number) => Math.min(steps - 1, Math.round((beat - bar.beat) * perBeat));
    for (const note of notes) column[step(note.beat)] = Math.max(column[step(note.beat)], String(note.fret - song.capo).length + 1);
    const offset = (target: number) => column.slice(0, target).reduce((sum, size) => sum + size, 0);
    const size = offset(steps);
    let names = "";
    for (const chord of chords) names = names.padEnd(Math.max(offset(step(chord.beat)), names ? names.length + 1 : 0)) + chord.label;
    const lines = strings.map((_, line) => column.map((cell, at) => {
      const note = notes.find(item => item.string === line + 1 && step(item.beat) === at);
      return (note ? String(note.fret - song.capo) : "").padEnd(cell, "-");
    }).join(""));
    const lead = notes.filter(note => note.melody).map(note => `${Number((note.beat - bar.beat + 1).toFixed(2))} ${noteName(note.midi)}`).join(", ");
    const wide = Math.max(size, names.length + 1);
    return { index, section: bar.section, number: bar.bar, names: names.padEnd(wide), lines: lines.map(line => line.padEnd(wide, "-")), lead };
  });
  const rows: (typeof blocks)[] = [];
  for (const block of blocks) {
    const row = rows.at(-1);
    const starts = block.number === 1 && block.index > 0;
    if (!row || starts || row.reduce((sum, item) => sum + item.names.length + 2, 2) + block.names.length + 2 > width) rows.push([block]);
    else row.push(block);
  }
  const head = [song.title + (song.artist ? ` · ${song.artist}` : ""),
    [song.key, `${song.bpm} BPM`, song.capo ? `capo ${song.capo}` : "no capo", song.tuning === "drop-d" ? "drop D" : ""].filter(Boolean).join(" · "), ""];
  return head.concat(rows.flatMap(row => [
    `${row[0].section} · bar ${row[0].number} (${row[0].index + 1})`,
    `   ${row.map(block => block.names).join("  ")}`.trimEnd(),
    ...strings.map((name, line) => `${name}|-${row.map(block => block.lines[line]).join("|-")}|`),
    ...(tune ? row.filter(block => block.lead).map(block => `   tune, bar ${block.number}: ${block.lead}`) : []), ""
  ])).join("\n");
}
