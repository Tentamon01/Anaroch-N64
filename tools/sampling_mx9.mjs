// Makes a Mixcraft project that plays a "note ladder" on every instrument, so Mixcraft can render clean
// single notes of exactly the instruments a song uses (File > Mix Down To Stems...).
//
// It copies the song's .mx9 and replaces the notes of every track's clip. The project keeps its size: the
// event count of each clip stays the same (the extra slots become harmless copies of the first controller
// event), so no chunk size has to change. Events are 16 bytes: a double with the time in ticks (500 per beat),
// the MIDI status, two data bytes and 5 constant bytes.
//
// usage: node tools/sampling_mx9.mjs graveyard|title
import fs from 'node:fs';
import pkg from '@tonejs/midi';
const { Midi } = pkg;
import { SONGS, ladder } from './songs.mjs';

const songKey = process.argv[2];
const song = SONGS[songKey];
if (!song) { console.error('usage: node tools/sampling_mx9.mjs graveyard|title'); process.exit(1); }

const mid = new Midi(fs.readFileSync(song.mid));
const bpm = mid.header.tempos[0].bpm;
const b = Buffer.from(fs.readFileSync(song.mx9));

// the clip event chunks, in track order
const clips = [];
for (let p = 0; (p = b.indexOf('CleM', p)) >= 0; p += 4) clips.push({ at: p + 8, count: b.readUInt32LE(p + 4) / 16 });
if (clips.length !== mid.tracks.length) throw new Error(`project has ${clips.length} clips, MIDI has ${mid.tracks.length} tracks`);

const readRecs = c => Array.from({ length: c.count }, (_, k) => {
  const o = c.at + k * 16;
  return { t: b.readDoubleLE(o), st: b[o + 8], d1: b[o + 9], d2: b[o + 10], tail: Buffer.from(b.subarray(o + 11, o + 16)) };
});

// project ticks per quarter note: compare the first note-on of track 0 in the project and in the MIDI file
const first = readRecs(clips[0]).find(r => (r.st & 0xf0) === 0x90).t;
const ratio = first / mid.tracks[0].notes[0].ticks;
const ppq = Math.round(ratio * mid.header.ppq / 5) * 5;
console.log(`${songKey}: ${bpm} BPM, project resolution ${ppq} ticks per beat (ratio ${ratio.toFixed(4)})`);
const toTicks = sec => sec * bpm / 60 * ppq;

const plan = [];
mid.tracks.forEach((track, i) => {
  const cfg = song.tracks[i];
  const noteOns = readRecs(clips[i]).filter(r => (r.st & 0xf0) === 0x90).length;
  if (noteOns !== track.notes.length) throw new Error(`track ${i} (${cfg.name}): ${noteOns} notes in the project, ${track.notes.length} in the MIDI`);
  if (track.instrument.number !== cfg.prog) throw new Error(`track ${i} (${cfg.name}): program ${track.instrument.number}, expected ${cfg.prog}`);

  const lad = ladder(cfg, track.notes.map(n => n.midi));
  const old = readRecs(clips[i]);
  const initial = old.filter(r => r.t === 0 && (r.st & 0xf0) !== 0x90 && (r.st & 0xf0) !== 0x80).slice(0, 4);
  const events = [];
  for (const l of lad) {
    events.push({ t: toTicks(l.start), st: 0x90, d1: l.key, d2: 112, tail: initial[0].tail });
    events.push({ t: toTicks(l.start + l.hold), st: 0x80, d1: l.key, d2: 0, tail: initial[0].tail });
  }
  events.sort((a, c) => a.t - c.t || (a.st === 0x80 ? -1 : 1));
  const room = clips[i].count - initial.length - events.length;
  if (room < 0) throw new Error(`track ${i} (${cfg.name}): ladder needs ${events.length} events, only ${clips[i].count - initial.length} available`);
  const pad = Array.from({ length: room }, () => ({ ...initial[0] }));       // harmless duplicates of the first controller
  const all = [...initial, ...pad, ...events];
  all.forEach((r, k) => {
    const o = clips[i].at + k * 16;
    b.writeDoubleLE(r.t, o); b[o + 8] = r.st; b[o + 9] = r.d1; b[o + 10] = r.d2; r.tail.copy(b, o + 11);
  });
  const end = lad[lad.length - 1].start + lad[lad.length - 1].hold + 4;
  console.log(`  ${String(i).padStart(2)} ${cfg.name.padEnd(18)} ${lad.length} keys [${lad.map(l => l.key).join(' ')}] ends at ${end.toFixed(0)} s`);
  plan.push({ track: i, name: cfg.name, prog: cfg.prog, kind: cfg.kind, notes: lad });
});

fs.mkdirSync('out/mx', { recursive: true });
fs.writeFileSync(`out/mx/${songKey}_sampling.mx9`, b);
fs.writeFileSync(`out/mx/${songKey}_ladder.json`, JSON.stringify(plan, null, 1));
console.log(`wrote out/mx/${songKey}_sampling.mx9 and out/mx/${songKey}_ladder.json`);
