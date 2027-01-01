import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { importer } from '@coderline/alphatab';
import { compileSong } from '../lib/song-file.ts';
import { songTex } from '../lib/song-tex.ts';

const read = tex => importer.ScoreLoader.loadAlphaTex(tex);
/** What the score plays, as [beat, midi], without the tied notes. */
function played(score) {
  return score.tracks[0].staves[0].bars.flatMap(bar => bar.voices[0].beats.flatMap(beat => beat.notes.filter(note => !note.isTieDestination)
    .map(note => [Number(((bar.masterBar.start + beat.playbackStart) / 960).toFixed(2)), note.realValue]))).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}
const wanted = song => song.tab.map(note => [Number(note.beat.toFixed(2)), note.midi]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
const compiled = (bars, extra = {}) => {
  const { song, problems } = compileSong({ format: 'fretflow-song/1', title: 'Test', bpm: 60, sections: [{ name: 'A', bars }], ...extra });
  assert.ok(song, JSON.stringify(problems));
  return song;
};
function same(song) {
  const score = read(songTex(song));
  assert.deepEqual(played(score), wanted(song), song.title);
  assert.equal(score.masterBars.length, song.bars.length);
  for (const bar of score.tracks[0].staves[0].bars) {
    const end = bar.voices[0].beats.at(-1);
    assert.equal(end.playbackStart + end.playbackDuration, bar.masterBar.calculateDuration(), `bar ${bar.index + 1} is full`);
  }
  return score;
}

test('the examples become scores with the same notes at the same time', () => {
  for (const name of readdirSync(new URL('../examples/songs/', import.meta.url))) {
    const song = compileSong(JSON.parse(readFileSync(new URL(`../examples/songs/${name}`, import.meta.url), 'utf8'))).song, score = same(song);
    assert.equal(score.title, song.title);
    assert.equal(score.tempo, song.bpm);
    assert.ok(score.tracks[0].staves[0].bars.some(bar => bar.voices[0].beats.some(beat => beat.hasChord)));
  }
});

test('capo, drop D, metres, odd rhythms and rests keep their sound', () => {
  same(compiled(['G', 'D:3 Em:1', 'N.C.'], { capo: 2, key: 'E minor' }));
  same(compiled(['D', { chords: 'D', melody: ['1.333 1:2', '1.667 1:3', '2.25 2:3 ~0.25', '3.5 1:0'] }], { tuning: 'drop-d', pattern: 'pick' }));
  same(compiled(['C G'], { meter: '6/8', pattern: 'B 3 2 1 2 3' }));
  same(compiled(['C'], { pattern: 'D - U D - U D - U D - U' }));
  same(compiled([{ tab: ['1 6:3 ~0.5', '3.75 1:5', '4.5 1:7'] }, { chords: 'Am', pattern: 'none' }]));
  same(compiled([{ tab: ['1 6:3', '1.25 5:2', '1.333 4:0', '2.5 1:3'] }]));
  const score = read(songTex(compiled(['G'], { capo: 3, tuning: 'drop-d' }))), staff = score.tracks[0].staves[0];
  assert.equal(staff.capo, 3);
  assert.equal(staff.tuning.at(-1), 38);
});

test('every key is one a staff can be written in, and every tempo one the classroom reads', () => {
  for (const letter of 'ABCDEFG') for (const sign of ['', '#', 'b']) for (const mode of ['', ' major', ' minor']) same(compiled(['C'], { key: letter + sign + mode }));
  assert.match(songTex(compiled(['C'], { key: 'G# major' })), /^\\ks Ab$/m);
  assert.match(songTex(compiled(['C'], { bpm: 92.3333333333 })), /^\\tempo 92\.333$/m);
  const metre = meter => compileSong({ format: 'fretflow-song/1', title: 'T', bpm: 60, meter, sections: [{ name: 'A', bars: ['C:33'] }] }).problems.some(one => one.where === 'meter');
  assert.equal(metre('33/4'), true); assert.equal(metre('32/4'), false);
});

test('words from the song file cannot break the score', () => {
  const song = compiled(['C'], { title: 'The "one" \\ <two>\n}', artist: '茉莉 {x}' });
  song.bars[0].section = song.chords[0].section = 'Verse "1" \\';
  const score = same(song);
  assert.equal(score.title, "The 'one' ' ‹two› }");
  assert.equal(score.artist, '茉莉 {x}');
});
