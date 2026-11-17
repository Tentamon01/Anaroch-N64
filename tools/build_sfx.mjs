// Converts the engine's sound effects (OGG/WAV, CC0 packs) into short mono WAVs in assets/sfx/,
// which the Makefile turns into .wav64. The choices follow the engine's AnarochAudio.ts.
// Needs SoX from MSYS2 (pacman -S mingw-w64-ucrt-x86_64-sox).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const SOX = 'C:/msys64/ucrt64/bin/sox.exe';
const SFX = 'G:/GitHub/Anaroch_Engine/public/audio/anaroch/sfx';
const G = f => `${SFX}/game/${f}`;
const IMPACT = f => `${SFX}/impact-sounds/Audio/${f}`;
const RPG = f => `${SFX}/rpg-audio/Audio/${f}`;
const UI = f => `${SFX}/interface-sounds/Audio/${f}`;

// ---- the level-up fanfare, made here: a short, dark brass call in D minor (two quick chords rising to a held D minor
// with the octave on top), a low drum under the first chord, the brass rounded off and given a stone hall's echo
function fanfare(dst) {
  const tmp = n => path.join('out', `_fan${n}.wav`);
  fs.mkdirSync('out', { recursive: true });
  const chord = (file, secs, notes, fadeOut) => execFileSync(SOX, ['-r', '22050', '-c', String(notes.length), '-n', '-c', '1', tmp(file), 'synth', String(secs),
    ...notes.flatMap(f => ['sawtooth', String(f)]), 'remix', '-', 'lowpass', '900', 'fade', 'q', '0.025', String(secs), String(fadeOut)]);
  chord(1, 0.17, [73.42, 146.83, 220.0], 0.04);                 // D2 D3 A3
  chord(2, 0.17, [87.31, 174.61, 261.63], 0.04);                // F2 F3 C4
  chord(3, 0.85, [73.42, 146.83, 220.0, 293.66, 174.61], 0.6);  // D2 D3 A3 D4 F3
  execFileSync(SOX, ['-n', '-r', '22050', '-c', '1', tmp(4), 'synth', '0.45', 'brownnoise', 'lowpass', '140', 'fade', 'q', '0.005', '0.45', '0.4', 'gain', '6']);   // the drum
  execFileSync(SOX, [tmp(1), tmp(2), tmp(3), tmp(5), 'pad', '0.03@0.17']);
  execFileSync(SOX, ['-m', tmp(5), tmp(4), dst, 'overdrive', '4', '20', 'reverb', '45', '50', '70', 'norm', '-1']);
  for (let n = 1; n <= 5; n++) fs.rmSync(tmp(n), { force: true });
}
fanfare(path.join('out', 'fanfare.wav'));

// ---- weather: thunder (a crack, then a long rolling rumble in a big space) and rain (soft noise that loops)
function thunder(dst, seed, roll) {
  const t = n => path.join('out', `_th${n}.wav`);
  execFileSync(SOX, ['-n', '-r', '22050', '-c', '1', t(1), 'synth', '0.35', 'pinknoise', 'highpass', '300', 'fade', 'q', '0.003', '0.35', '0.3', 'gain', '-2', 'remix', '1']);
  execFileSync(SOX, ['-R', '-n', '-r', '22050', '-c', '1', t(2), 'synth', String(roll), 'brownnoise', 'synth', String(roll), 'sine', 'amod', String(1.3 + seed * 0.7), '60', 'lowpass', '260', 'fade', 'q', '0.15', String(roll), String(roll * 0.75)]);
  execFileSync(SOX, ['-m', t(1), t(2), dst, 'reverb', '70', '50', '100', 'norm', '-1']);
  for (let n = 1; n <= 2; n++) fs.rmSync(t(n), { force: true });
}
thunder(path.join('out', 'thunder1.wav'), 0, 3.2);
thunder(path.join('out', 'thunder2.wav'), 1, 2.6);
execFileSync(SOX, ['-R', '-n', '-r', '22050', '-c', '1', path.join('out', 'rain.wav'), 'synth', '3.0', 'pinknoise', 'highpass', '500', 'lowpass', '5000', 'norm', '-1']);

// ---- the title's chime (a choice made): two bell strokes a fourth apart, B5 then E6, each with a bell's own overtones
// (2, 2.76, 5.4 times its pitch) fading slowly, in a cold stone echo
function chime(dst) {
  const t = n => path.join('out', `_ch${n}.wav`);
  const parts = [];
  [[987.77, 0], [1318.51, 0.085]].forEach(([f, at], i) => {
    [[1, 0], [2, -8], [2.76, -12], [5.4, -20]].forEach(([m, g], j) => {
      const n = `${i}${j}`;
      execFileSync(SOX, ['-n', '-r', '22050', '-c', '1', t(n), 'synth', '1.8', 'sine', String(f * m), 'fade', 'l', '0.002', '1.8', String(1.8 - 0.002 - j * 0.3), 'gain', String(g - 6), 'pad', String(at)]);
      parts.push(t(n));
    });
  });
  execFileSync(SOX, ['-m', ...parts, dst, 'reverb', '55', '40', '90', 'norm', '-2']);
  for (const f of parts) fs.rmSync(f, { force: true });
}
chime(path.join('out', 'chime.wav'));

// ---- the splash's scream: a man's voice made here, "AAAH" (a rough sawtooth rising to a shriek and falling away, through
// the vowel's two bands, shaking, a rasp in it), fading and dulling as he is dragged off into the dark
function scream(dst) {
  const t = n => path.join('out', `_sc${n}.wav`);
  execFileSync(SOX, ['-n', '-r', '22050', '-c', '1', t(1), 'synth', '0.22', 'sawtooth', '190-360']);
  execFileSync(SOX, ['-n', '-r', '22050', '-c', '1', t(2), 'synth', '1.7', 'sawtooth', '360-170']);
  execFileSync(SOX, [t(1), t(2), t(3)]);
  execFileSync(SOX, ['-n', '-r', '22050', '-c', '1', t(4), 'synth', '1.92', 'pinknoise', 'gain', '-22']);   // the breath in it
  execFileSync(SOX, ['-m', t(3), t(4), t(5)]);
  execFileSync(SOX, [t(5), t(6), 'bandpass', '760', '260', 'gain', '6']);                                 // "ah": its first band
  execFileSync(SOX, [t(5), t(7), 'bandpass', '1150', '360', 'gain', '2']);                                // and its second
  execFileSync(SOX, ['-m', t(6), t(7), dst, 'tremolo', '7.5', '35', 'overdrive', '12', '30', 'fade', 'q', '0.03', '1.92', '1.3', 'reverb', '35', '50', '60', 'norm', '-1']);
  for (let n = 1; n <= 7; n++) fs.rmSync(t(n), { force: true });
}
scream(path.join('out', 'scream.wav'));

// name -> [source, gain dB, max seconds]. Names ending in a digit are variants picked at random in the game.
const LIST = {
  swing1: [G('swing/swish_03.wav'), 0, 0.6], swing2: [G('swing/swish_05.wav'), 0, 0.6], swing3: [G('swing/swish_08.wav'), 0, 0.6],
  hit1: [G('sword/sword_01.ogg'), 0, 0.7], hit2: [G('sword/sword_04.ogg'), 0, 0.7],
  crit1: [G('sword/clash_02.ogg'), -2, 0.9],
  gatk1: [G('creature/monster_02.ogg'), -3, 1.0], gatk2: [G('creature/attack_04.ogg'), -3, 1.0],
  ghurt1: [G('creature/hurt_01.ogg'), -2, 0.8], ghurt2: [G('creature/hurt_03.ogg'), -2, 0.8],
  gdie1: [G('creature/die_01.ogg'), 0, 1.6], gdie2: [G('creature/die_03.ogg'), 0, 1.6],
  hhurt1: [IMPACT('impactSoft_heavy_001.ogg'), 0, 0.6], hhurt2: [IMPACT('impactPunch_heavy_002.ogg'), 0, 0.6],
  coin: [RPG('handleCoins.ogg'), 0, 1.0],
  potion: [IMPACT('impactGlass_light_002.ogg'), 0, 0.8],
  drink: [RPG('metalPot2.ogg'), -2, 0.8],
  levelup: ['out/fanfare.wav', -1, 1.4],      // made by fanfare() above
  thunder1: ['out/thunder1.wav', 0, 3.2], thunder2: ['out/thunder2.wav', 0, 2.6],   // made by thunder() above
  rain: ['out/rain.wav', -8, 3.0],
  chime: ['out/chime.wav', -2, 2.0],         // made by chime() above
  scream: ['out/scream.wav', -1, 2.2],       // made by scream() above             // loops (no fade at its end)
  step1: [IMPACT('footstep_grass_000.ogg'), -9, 0.4], step2: [IMPACT('footstep_grass_002.ogg'), -9, 0.4], step3: [IMPACT('footstep_grass_004.ogg'), -9, 0.4],
};

fs.mkdirSync('assets/sfx', { recursive: true });
for (const [name, [src, gain, maxLen]] of Object.entries(LIST)) {
  const dst = path.join('assets/sfx', `${name}.wav`);
  // mono, 22 kHz, 16 bit; normalise to -1 dB then apply the per-sound gain; trim to maxLen with a short fade
  const fade = name === 'rain' ? [] : ['fade', 't', '0', String(maxLen), '0.05'];
  execFileSync(SOX, [src, '-b', '16', '-c', '1', '-r', '22050', dst, 'trim', '0', String(maxLen), 'norm', '-1', 'gain', String(gain), ...fade]);
}
let h = '// Generated by tools/build_sfx.mjs. Do not edit.\n#pragma once\n\nenum {\n';
for (const name of Object.keys(LIST)) h += `  SFX_${name.toUpperCase()},\n`;
h += '  SFX_COUNT\n};\n\nstatic const char *const sfx_files[SFX_COUNT] = {\n';
for (const name of Object.keys(LIST)) h += `  "rom:/${name}.wav64",\n`;
h += '};\n';
fs.writeFileSync('src/sfx_list.h', h);
console.log(`wrote ${Object.keys(LIST).length} sounds to assets/sfx and src/sfx_list.h`);
