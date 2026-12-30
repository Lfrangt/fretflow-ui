import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compileSong, handProblem, songPerformance, PATTERNS } from '../lib/song-file.ts';
import { chordShape, OPEN_SHAPES, OPEN_STRINGS, parseShape, pitchClass, songVoicings, soundingChord } from '../lib/song-shapes.ts';
import { isSongId, songId } from '../lib/song-store.ts';
import { textTab } from '../lib/song-tab.ts';
import { evidenceOptions, evidenceText } from '../lib/song-evidence.ts';

const song = (bars, extra = {}) => ({ format: 'fretflow-song/1', title: 'Test', bpm: 60, sections: [{ name: 'A', bars }], ...extra });
const compiled = (...args) => {
  const { song: result, problems } = compileSong(song(...args));
  assert.deepEqual(problems.filter(item => item.level === 'error'), []);
  return result;
};
const errors = input => compileSong(input).problems.filter(item => item.level === 'error').map(item => `${item.where}: ${item.message}`).join('\n');
const played = result => result.tab.map(note => [note.beat, note.string, note.fret]);

const TONES = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus2: [0, 2, 7], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], add9: [0, 2, 4, 7] };
function assertChord(name, shape, tuning = 'standard') {
  const [, root, quality, bass] = /^([A-G][#b]?)([^/]*)(?:\/(.+))?$/.exec(name);
  const allowed = TONES[quality].map(tone => (pitchClass(root) + tone) % 12);
  const pitches = shape.flatMap((fret, index) => fret < 0 ? [] : [OPEN_STRINGS[tuning][index] + fret]);
  const wanted = bass ? pitchClass(bass) : pitchClass(root);
  assert.equal(Math.min(...pitches) % 12, wanted, `${name} bass`);
  for (const pitch of pitches) assert.ok(allowed.includes(pitch % 12) || pitch % 12 === wanted, `${name} has a wrong note`);
  // The fifth may be left out; the notes that name the chord may not.
  for (const tone of TONES[quality].filter(tone => tone !== 7)) assert.ok(pitches.some(pitch => pitch % 12 === (pitchClass(root) + tone) % 12), `${name} lacks ${tone}`);
}

test('every built-in and movable chord shape spells its own name and fits one hand', () => {
  for (const name of Object.keys(OPEN_SHAPES)) assertChord(name, parseShape(OPEN_SHAPES[name]));
  for (const root of ['C', 'C#', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']) for (const quality of ['', 'm', '7', 'm7', 'maj7', 'sus4', '7sus4']) {
    const shape = chordShape(root + quality);
    assertChord(root + quality, shape);
    assert.equal(handProblem(shape.flatMap((fret, index) => fret < 0 ? [] : [{ string: 6 - index, fret }])), null, root + quality);
  }
  for (const name of ['D', 'E', 'G']) assertChord(name, chordShape(name, 'drop-d'), 'drop-d');
});

test('beginner chords use open shapes near the nut', () => {
  for (const name of ['C', 'D', 'E', 'G', 'A', 'Am', 'Dm', 'Em']) assert.ok(Math.max(...chordShape(name)) <= 3, name);
});

test('bars fill the meter, repeat in order and keep the last chord when none is written', () => {
  const result = compiled(['C:3 G:1', { tab: ['1 6:3'] }], { sections: [{ name: 'A', repeat: 2, bars: ['C:3 G:1', { tab: ['1 6:3'] }] }] });
  assert.equal(result.beats, 16);
  assert.deepEqual(result.chords.map(chord => [chord.label, chord.beat, chord.end]), [['C', 0, 3], ['G', 3, 8], ['C', 8, 11], ['G', 11, 16]]);
  assert.equal(compiled(['Am'], { meter: '6/8' }).beats, 3);
});

test('mistakes name the section and bar', () => {
  assert.match(errors(song(['C', 'C:2 G:1'])), /A, bar 2: The chord lengths add up to 3 beats; this bar has 4/);
  assert.match(errors(song(['Hello'])), /bar 1: "Hello" is not a chord name/);
  assert.match(errors(song([{ chords: 'C', tab: ['5 1:0'] }])), /starts outside the bar/);
  assert.match(errors(song([{ chords: 'C', tab: ['1 1:0 1:3'] }])), /one string twice/);
  assert.match(errors(song([{ chords: 'C', tab: ['1 1:0', '1 1:3'] }])), /String 1 is played twice/);
  assert.match(errors(song([{ chords: 'C', tab: ['1 7:0'] }])), /not a note/);
  assert.match(errors(song([{ chords: 'C', tab: ['1 1:15'] }], { capo: 7 })), /past the end of the neck/);
  assert.match(errors(song(['C'], { pattern: 'D X' })), /"X" is not a pattern token/);
  assert.match(errors(song(['N.C.'])), /no chords and no notes/);
  assert.match(errors(song(['C'], { bpm: '90' })), /bpm must be a number/);
  for (const input of [null, [], 'x', {}, song([]), song([null, 3]), { ...song(['C']), sections: [null] }, song([{ chords: 'C', melody: 'x' }])]) assert.equal(compileSong(input).song, null);
});

test('a repeated bar reports its problem once', () => {
  assert.equal(compileSong({ ...song(['C']), sections: [{ name: 'A', repeat: 8, bars: ['C:1'] }] }).problems.length, 1);
});

test('patterns play the chord shape and every chord change', () => {
  assert.deepEqual(played(compiled(['C'], { pattern: 'B 3 - 1' })), [[0, 5, 3], [1, 3, 0], [3, 1, 0]]);
  // String 6 is muted in C, so it moves to string 5.
  assert.deepEqual(played(compiled(['C'], { pattern: '6 - - -' })), [[0, 5, 3]]);
  const changes = compiled(['C:2.5 G:1.5'], { pattern: 'D - - -' });
  assert.deepEqual([...new Set(changes.tab.map(note => note.beat))], [0, 2.5]);
  for (const [name, meters] of Object.entries(PATTERNS)) for (const [meter, text] of Object.entries(meters)) {
    assert.ok(compiled(['Am'], { meter, pattern: name }).tab.length, `${name} ${meter} ${text}`);
  }
});

test('the accompaniment leaves the melody string alone while the tune rings', () => {
  const result = compiled([{ chords: 'C', melody: ['1 2:3 ~2'] }], { pattern: 'D D D D' });
  const second = result.tab.filter(note => note.string === 2);
  assert.deepEqual(second.map(note => [note.beat, note.fret, Boolean(note.melody)]), [[0, 3, true], [2, 1, false], [3, 1, false]]);
});

test('no string sounds two notes at once, and triplets land on exact thirds', () => {
  const result = compiled([{ chords: 'G', tab: ['1 3:0 ~4', '1.333 3:2', '1.667 3:4'] }]);
  assert.deepEqual(result.tab.map(note => [note.beat, note.end]), [[0, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 4]]);
});

test('stretches and too many fingers are warnings with the beat', () => {
  const warnings = compileSong(song([{ chords: 'C', tab: ['1 6:1 1:7'] }])).problems;
  assert.match(warnings[0].message, /Beat 1 needs a stretch from fret 1 to fret 7/);
  assert.equal(handProblem([{ string: 6, fret: 1 }, { string: 5, fret: 3 }, { string: 4, fret: 3 }, { string: 3, fret: 2 }, { string: 2, fret: 1 }, { string: 1, fret: 1 }]), null);
});

test('a capo raises pitch while the page keeps absolute frets', () => {
  const result = compiled([{ chords: 'G', tab: ['1 6:3'] }], { capo: 2 });
  assert.deepEqual([result.tab[0].fret, result.tab[0].midi], [5, 45]);
  assert.equal(result.chords[0].markers.find(marker => marker.string === 6).fret, 5);
  assert.match(textTab(result), /E\|-3-/);
});

test('the practice view receives seconds, positions and one step per chord', () => {
  const performance = songPerformance(compiled(['C G', 'N.C.'], { bpm: 120 }));
  assert.equal(performance.duration, 4);
  assert.deepEqual(performance.chords.map(chord => [chord.label, chord.start, chord.end]), [['C', 0, 1], ['G', 1, 2], ['N.C.', 2, 4]]);
  for (const note of performance.notes) assert.equal([0, 64, 59, 55, 50, 45, 40][note.string] + note.fret, note.midi);
});

test('the bundled examples are playable without a warning', () => {
  const folder = new URL('../examples/songs/', import.meta.url);
  for (const name of readdirSync(folder)) {
    const { song: result, problems } = compileSong(JSON.parse(readFileSync(new URL(name, folder), 'utf8')));
    assert.ok(result, name); assert.deepEqual(problems, [], name);
    assert.equal(`${songId(result.title)}.json`, name);
  }
});

test('the example in the format guide is valid', () => {
  const guide = readFileSync(new URL('../docs/SONG-FILE.md', import.meta.url), 'utf8');
  assert.deepEqual(compileSong(JSON.parse(/```json\n([\s\S]*?)```/.exec(guide)[1])).problems, []);
});

test('song names cannot leave the songs folder and other scripts survive', () => {
  assert.equal(songId("Isn't She Lovely!"), 'isnt-she-lovely');
  assert.equal(songId('晴天 (Live)'), '晴天-live');
  for (const id of ['../secret', 'a/b', '.env', '', 'a.json', 'a\\b']) assert.equal(isSongId(id), false, id);
});

test('evidence is written on the bar grid and can be read again at another tempo', () => {
  const heard = { duration: 4, tempo: { bpm: 120 }, key: { label: 'C' }, chords: [{ start: 0, end: 2, label: 'C', root: 0 }, { start: 2, end: 4, label: 'G', root: 7 }], notes: [{ start: 1, end: 1.5, midi: 64, activation: .9 }] };
  assert.match(evidenceText(heard), /1  C@1\n {5}E4@3\n {2}2  G@1/);
  assert.match(evidenceText(heard, { bpm: 60 }), /1  C@1 G@3\n {5}E4@2/);
});

test('Claude Code and Codex read the same instructions', () => {
  const read = folder => readFileSync(new URL(`../${folder}/skills/fretflow-song/SKILL.md`, import.meta.url), 'utf8');
  assert.equal(read('.claude'), read('.agents'));
});

test('another fingering keeps the chord it is named after, with a capo or in drop D', () => {
  for (const [capo, tuning] of [[0, 'standard'], [2, 'standard'], [7, 'standard'], [0, 'drop-d'], [2, 'drop-d']]) for (const chord of ['G', 'C', 'Em', 'D/F#']) {
    for (const range of [{ min: 0, max: 5 }, { min: 5, max: 12 }, { min: 8, max: 17 }]) {
      const choices = songVoicings(chord, range, capo, tuning);
      assert.ok(choices.length, `${chord} capo ${capo} ${range.min}-${range.max}`);
      for (const markers of choices) {
        assert.ok(markers.every(marker => marker.fret >= capo && marker.fret <= 21), 'no fret behind the capo or past the neck');
        // Take the capo away again: what is left has to spell the printed name.
        const shape = Array(6).fill(-1);
        for (const marker of markers) shape[6 - marker.string] = marker.fret - capo;
        const pitches = shape.flatMap((fret, index) => fret < 0 ? [] : [OPEN_STRINGS[tuning][index] + fret]);
        const [root, bass = root] = chord.replace('m', '').split('/').map(pitchClass);
        const tones = (chord.includes('m') ? [0, 3, 7] : [0, 4, 7]).map(tone => (root + tone) % 12);
        assert.deepEqual([...new Set(pitches.map(pitch => pitch % 12))].sort(), [...tones].sort(), `${chord} capo ${capo} ${tuning} ${shape}`);
        if (chord.includes('/')) assert.equal(Math.min(...pitches) % 12, bass);
      }
    }
  }
});

test('chord names move up by the capo when the capo is dropped', () => {
  assert.deepEqual(['G', 'Bm7', 'D/F#', 'N.C.'].map(name => soundingChord(name, 2)), ['A', 'C#m7', 'E/Ab', 'N.C.']);
  assert.equal(soundingChord('Bb', 0), 'Bb');
});

test('listening options that cannot make a bar grid are refused with a reason', () => {
  for (const beats of ['0', '0.0001', '-1', 'x', '', '33', 'Infinity']) assert.throws(() => evidenceOptions({ beats }), /--beats must be a number from 1 to 32/, beats);
  for (const bpm of ['0', '1e9', 'x']) assert.throws(() => evidenceOptions({ bpm }), /--bpm must be a number from 30 to 240/, bpm);
  assert.throws(() => evidenceOptions({ offset: '-1' }), /--offset/);
  assert.deepEqual(evidenceOptions({ beats: '3', bpm: '92.5', offset: '0' }), { barBeats: 3, bpm: 92.5, offset: 0 });
  assert.deepEqual(evidenceOptions({}), { barBeats: undefined, bpm: undefined, offset: undefined });
});

test('the listen command refuses a bad bar length before it does any work', () => {
  const cli = fileURLToPath(new URL('../cli/fretflow.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [cli, 'listen', cli, '--beats', '0'], { encoding: 'utf8', timeout: 20_000 });
  assert.equal(result.status, 1);
  assert.equal(result.stderr.trim(), '--beats must be a number from 1 to 32.');
});
