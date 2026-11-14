// Builds a SoundFont (.sf2) for one song from the stems Mixcraft rendered out of the sampling project
// (tools/sampling_mx9.mjs): every instrument of the song, sampled at a few keys, looped where it sustains.
//
// usage: node tools/build_sf2.mjs graveyard|title
// reads  out/mx/<song>_ladder.json, out/mx/ladder_<song>/*.wav        (the stems; names contain "[track NN]")
// writes assets/sf2/<song>.sf2 and out/mx/samples_<song>/*.wav        (the cut samples, for a look or a listen)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { SONGS } from './songs.mjs';

const SOX = 'C:/msys64/ucrt64/bin/sox.exe';
const songKey = process.argv[2];
const song = SONGS[songKey];
if (!song) { console.error('usage: node tools/build_sf2.mjs graveyard|title'); process.exit(1); }
const plan = JSON.parse(fs.readFileSync(`out/mx/${songKey}_ladder.json`, 'utf8'));
const stemDir = `out/mx/ladder_${songKey}`;
const sampleDir = `out/mx/samples_${songKey}`;
fs.rmSync(sampleDir, { recursive: true, force: true });
fs.mkdirSync(sampleDir, { recursive: true });
fs.mkdirSync('out/mx/tmp', { recursive: true });

// ---------- reading stems ----------
function readWav(file) { // 16 bit PCM mono (as written by sox) -> Float32Array
  const b = fs.readFileSync(file);
  let o = 12;
  while (o < b.length) {
    const id = b.toString('latin1', o, o + 4), n = b.readUInt32LE(o + 4);
    if (id === 'data') {
      const cnt = Math.min(n, b.length - o - 8) >> 1, out = new Float32Array(cnt);
      for (let i = 0; i < cnt; i++) out[i] = b.readInt16LE(o + 8 + i * 2) / 32768;
      return out;
    }
    o += 8 + n + (n & 1);
  }
  throw new Error(`${file}: no data chunk`);
}
function writeWav(file, data, rate) {
  const b = Buffer.alloc(44 + data.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + data.length * 2, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(data.length * 2, 40);
  for (let i = 0; i < data.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(data[i] * 32767))), 44 + i * 2);
  fs.writeFileSync(file, b);
}
const stemFiles = fs.readdirSync(stemDir).filter(f => f.endsWith('.wav'));
const stemFor = track => {
  const tag = `[track ${String(track + 1).padStart(2, '0')}]`;
  const f = stemFiles.find(n => n.includes(tag));
  if (!f) throw new Error(`no stem for ${tag} in ${stemDir}`);
  return path.join(stemDir, f);
};

// ---------- cutting samples ----------
const samples = []; // { name, data (Float32Array), rate, key, loopStart, loopEnd, preset index }
const presets = []; // { name, prog, release, loop, zones: [{ sample, key, lo, hi }] }
let globalPeak = 0;

for (const t of plan) {
  const cfg = song.tracks[t.track];
  const tmp = `out/mx/tmp/${songKey}_${t.track}.wav`;
  execFileSync(SOX, [stemFor(t.track), '-b', '16', tmp, 'remix', '1,2', 'rate', '-v', String(cfg.rate)]);
  const x = readWav(tmp);
  const rate = cfg.rate;
  const preset = { name: cfg.name.slice(0, 19), prog: cfg.prog, release: cfg.release, loop: cfg.kind === 'pad', zones: [] };
  for (const n of t.notes) {
    // where does the sound really start? (the first 3 % of the note's loudest point)
    const a = Math.floor((n.start - 0.1) * rate), z = Math.floor((n.start + n.hold) * rate);
    let peak = 0;
    for (let i = Math.max(0, a); i < Math.min(x.length, z); i++) peak = Math.max(peak, Math.abs(x[i]));
    if (peak < 0.005) throw new Error(`${cfg.name} key ${n.key}: the stem is silent at ${n.start} s`);
    let onset = Math.max(0, a);
    while (onset < z && Math.abs(x[onset]) < peak * 0.03) onset++;
    const begin = Math.max(0, onset - Math.floor(0.004 * rate));
    const f0 = 440 * Math.pow(2, (n.key - 69) / 12), period = rate / f0;

    let data, loopStart = 0, loopEnd = 0;
    if (cfg.kind === 'pluck') {
      const len = Math.floor(cfg.win * rate);
      data = Float32Array.from(x.subarray(begin, begin + len));
      const fade = Math.floor(0.08 * rate);
      for (let i = 0; i < fade; i++) data[len - fade + i] *= 1 - i / fade;   // the sample ends in silence, no click
    } else {
      const X = Math.floor(0.3 * rate);                                    // crossfade length
      const attack = Math.floor(cfg.attack * rate);
      const loopLen = Math.max(1, Math.round(cfg.loop * rate / period)) * Math.round(period); // a whole number of periods
      const total = attack + X + loopLen;
      data = Float32Array.from(x.subarray(begin, begin + total));
      loopStart = attack + X; loopEnd = total;
      // equal-power crossfade of the loop's tail into the steady part just before the loop start,
      // so that the jump from the loop end back to the loop start is seamless
      for (let i = 0; i < X; i++) {
        const th = (i / X) * Math.PI / 2;
        data[loopEnd - X + i] = data[loopEnd - X + i] * Math.cos(th) + data[loopStart - X + i] * Math.sin(th);
      }
    }
    let pk = 0; for (const v of data) pk = Math.max(pk, Math.abs(v));
    globalPeak = Math.max(globalPeak, pk);
    samples.push({ name: `${cfg.name.slice(0, 14)} ${n.key}`, data, rate, key: n.key, loopStart, loopEnd });
    preset.zones.push({ sample: samples.length - 1, key: n.key, lo: 0, hi: 127 });
  }
  // key ranges: split between neighbouring sampled keys, the outer zones reach to the ends
  preset.zones.sort((p, q) => p.key - q.key);
  preset.zones.forEach((zn, i) => {
    zn.lo = i === 0 ? 0 : preset.zones[i - 1].hi + 1;
    zn.hi = i === preset.zones.length - 1 ? 127 : Math.floor((zn.key + preset.zones[i + 1].key) / 2);
  });
  presets.push(preset);
}

// one gain for everything: the loudest sample just below full scale, the balance between instruments stays as rendered
const gain = 0.92 / globalPeak;
console.log(`${songKey}: ${samples.length} samples, ${presets.length} presets, gain x${gain.toFixed(2)}`);
let totalSamples = 0;
for (const s of samples) {
  for (let i = 0; i < s.data.length; i++) s.data[i] *= gain;
  totalSamples += s.data.length;
  writeWav(path.join(sampleDir, `${s.name}.wav`), s.data, s.rate);
  if (s.loopEnd) { // how big is the jump at the loop point, compared with the signal
    let sq = 0; for (let i = s.loopStart; i < s.loopEnd; i++) sq += s.data[i] ** 2;
    const rms = Math.sqrt(sq / (s.loopEnd - s.loopStart)), jump = Math.abs(s.data[s.loopEnd - 1] - s.data[s.loopStart]);
    if (jump > rms * 0.6) console.log(`  note: ${s.name}: loop jump ${jump.toFixed(3)} vs rms ${rms.toFixed(3)}`);
  }
}
console.log(`  ${(totalSamples * 2 / 1024).toFixed(0)} KB of 16-bit sample data (before VADPCM, which makes it about 3.5x smaller)`);

// ---------- writing the SF2 ----------
const u16 = n => { const b = Buffer.alloc(2); b.writeUInt16LE(n & 0xffff); return b; };
const s16 = n => { const b = Buffer.alloc(2); b.writeInt16LE(n); return b; };
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
const name20 = s => { const b = Buffer.alloc(20); b.write(s.slice(0, 19), 0, 'latin1'); return b; };
const chunk = (id, body) => Buffer.concat([Buffer.from(id, 'latin1'), u32(body.length), body, body.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]);
const list = (type, ...chunks) => chunk('LIST', Buffer.concat([Buffer.from(type, 'latin1'), ...chunks]));

// sample data with 46 zero points after every sample (required by the format)
const smpl = []; const starts = []; let pos = 0;
for (const s of samples) {
  const b = Buffer.alloc((s.data.length + 46) * 2);
  for (let i = 0; i < s.data.length; i++) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(s.data[i] * 32767))), i * 2);
  smpl.push(b); starts.push(pos); pos += s.data.length + 46;
}
const shdr = samples.map((s, i) => Buffer.concat([
  name20(s.name), u32(starts[i]), u32(starts[i] + s.data.length),
  u32(starts[i] + (s.loopEnd ? s.loopStart : s.data.length - 8)), u32(starts[i] + (s.loopEnd ? s.loopEnd : s.data.length - 1)),
  u32(s.rate), Buffer.from([s.key]), Buffer.from([0]), u16(0), u16(1)]));
shdr.push(Buffer.concat([name20('EOS'), u32(0), u32(0), u32(0), u32(0), u32(0), Buffer.from([0, 0]), u16(0), u16(0)]));

const GEN = { keyRange: 43, releaseVolEnv: 38, instrument: 41, sampleID: 53, sampleModes: 54, rootKey: 58 };
const gen = (op, amount) => Buffer.concat([u16(op), amount]);
const timecents = sec => s16(Math.round(1200 * Math.log2(sec)));

const phdr = [], pbag = [], pgen = [], inst = [], ibag = [], igen = [];
let igenCount = 0, ibagCount = 0;
presets.forEach((p, pi) => {
  phdr.push(Buffer.concat([name20(p.name), u16(p.prog), u16(0), u16(pi), u32(0), u32(0), u32(0)]));
  pbag.push(Buffer.concat([u16(pi), u16(0)]));
  pgen.push(gen(GEN.instrument, u16(pi)));
  inst.push(Buffer.concat([name20(p.name), u16(ibagCount)]));
  for (const zn of p.zones) {
    ibag.push(Buffer.concat([u16(igenCount), u16(0)])); ibagCount++;
    const gens = [
      gen(GEN.keyRange, Buffer.from([zn.lo, zn.hi])),
      gen(GEN.releaseVolEnv, timecents(p.release)),
    ];
    if (p.loop) gens.push(gen(GEN.sampleModes, u16(1)));
    gens.push(gen(GEN.rootKey, u16(zn.key)), gen(GEN.sampleID, u16(zn.sample)));
    igen.push(...gens); igenCount += gens.length;
  }
});
phdr.push(Buffer.concat([name20('EOP'), u16(255), u16(0), u16(presets.length), u32(0), u32(0), u32(0)]));
pbag.push(Buffer.concat([u16(presets.length), u16(0)]));
pgen.push(Buffer.alloc(4));
inst.push(Buffer.concat([name20('EOI'), u16(ibagCount)]));
ibag.push(Buffer.concat([u16(igenCount), u16(0)]));
igen.push(Buffer.alloc(4));

const sf2 = chunk('RIFF', Buffer.concat([
  Buffer.from('sfbk', 'latin1'),
  list('INFO',
    chunk('ifil', Buffer.concat([u16(2), u16(1)])),
    chunk('isng', Buffer.from('EMU8000\0', 'latin1')),
    chunk('INAM', Buffer.from(`Anaroch ${songKey}\0\0`, 'latin1').subarray(0, 18))),
  list('sdta', chunk('smpl', Buffer.concat(smpl))),
  list('pdta',
    chunk('phdr', Buffer.concat(phdr)), chunk('pbag', Buffer.concat(pbag)), chunk('pmod', Buffer.alloc(10)), chunk('pgen', Buffer.concat(pgen)),
    chunk('inst', Buffer.concat(inst)), chunk('ibag', Buffer.concat(ibag)), chunk('imod', Buffer.alloc(10)), chunk('igen', Buffer.concat(igen)),
    chunk('shdr', Buffer.concat(shdr))),
]));
fs.mkdirSync('assets/sf2', { recursive: true });
fs.writeFileSync(`assets/sf2/${songKey}.sf2`, sf2);
console.log(`wrote assets/sf2/${songKey}.sf2 (${(sf2.length / 1024).toFixed(0)} KB)`);
for (const p of presets) console.log(`  prog ${String(p.prog).padStart(3)} ${p.name.padEnd(19)} ${p.zones.map(z => `${z.lo}-${z.hi}@${z.key}`).join(' ')}${p.loop ? '  (looped)' : ''}`);
