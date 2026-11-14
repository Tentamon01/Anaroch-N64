// The songs used in the game, and how each Mixcraft instrument gets sampled into the SoundFont.
// Track order = the order of the tracks in the MIDI file = the order of the tracks in the .mx9 project.
//
// kind 'pad'   : sustained sound. The sample is the attack plus a looped section.
//   attack = seconds of attack before the loop starts, loop = seconds of the looped section
// kind 'pluck' : decaying sound. The sample is played once from the start; win = seconds of sound kept
// step         : widest gap (semitones) between sampled keys; the other keys are pitched from the nearest one
// rate         : sample rate of the converted samples, release: SoundFont release time in seconds
export const SONGS = {
  graveyard: {
    mid: 'assets/music/graveyard.mid',
    mx9: 'G:/GitHub/Mixcraft/Anaroch/Tristram-Style Song/v2/Ashen Hollow v2/Ashen Hollow v2.mx9',
    tracks: [
      { name: 'Twelve String',   prog: 25,  kind: 'pluck', win: 1.6, step: 4, rate: 32000, release: 0.35 },
      { name: 'Classical Guitar', prog: 24, kind: 'pluck', win: 1.8, step: 4, rate: 32000, release: 0.35 },
      { name: 'English Horn',    prog: 69,  kind: 'pad', attack: 0.40, loop: 1.4, step: 5, rate: 22050, release: 0.6 },
      { name: 'Ethereal Vox',    prog: 54,  kind: 'pad', attack: 0.60, loop: 1.6, step: 5, rate: 22050, release: 0.9 },
      { name: 'Cello Lament',    prog: 42,  kind: 'pad', attack: 0.40, loop: 1.4, step: 5, rate: 22050, release: 0.6 },
      { name: 'Choir Pestilence', prog: 52, kind: 'pad', attack: 1.00, loop: 1.8, step: 6, rate: 22050, release: 1.2 },
      { name: 'Cavernous Strings', prog: 48, kind: 'pad', attack: 1.00, loop: 1.8, step: 6, rate: 22050, release: 1.2 },
      { name: 'Drone ganymed',   prog: 95,  kind: 'pad', attack: 1.20, loop: 2.2, step: 8, rate: 22050, release: 1.5 },
      { name: 'Fretless Bass',   prog: 35,  kind: 'pluck', win: 1.8, step: 4, rate: 22050, release: 0.3 },
      { name: 'Church Bells',    prog: 14,  kind: 'pluck', win: 3.2, step: 6, rate: 32000, release: 1.2 },
      { name: 'Timpani',         prog: 47,  kind: 'pluck', win: 1.6, step: 6, rate: 22050, release: 0.5 },
      { name: 'Ambient Wind',    prog: 122, kind: 'pad', attack: 1.50, loop: 2.4, step: 8, rate: 22050, release: 1.5 },
    ],
  },
  title: {
    mid: 'assets/music/title.mid',
    mx9: 'G:/GitHub/Mixcraft/Anaroch/Title/Anaroch Title Theme/Anaroch Title Theme.mx9',
    tracks: [
      { name: 'French Horns',    prog: 60,  kind: 'pad', attack: 0.40, loop: 1.4, step: 5, rate: 22050, release: 0.6 },
      { name: 'Concert Choir',   prog: 52,  kind: 'pad', attack: 0.80, loop: 1.8, step: 6, rate: 22050, release: 1.0 },
      { name: 'Cello',           prog: 42,  kind: 'pad', attack: 0.40, loop: 1.4, step: 5, rate: 22050, release: 0.6 },
      { name: 'Fretless Bass',   prog: 35,  kind: 'pluck', win: 1.8, step: 4, rate: 22050, release: 0.3 },
      { name: 'Pipe Organ',      prog: 19,  kind: 'pad', attack: 0.25, loop: 1.2, step: 6, rate: 22050, release: 0.5 },
      { name: 'Cavernous Strings', prog: 48, kind: 'pad', attack: 1.00, loop: 1.8, step: 6, rate: 22050, release: 1.2 },
      { name: 'Strings Tremolo', prog: 44,  kind: 'pad', attack: 0.30, loop: 1.4, step: 5, rate: 22050, release: 0.4 },
      { name: 'Orchestra Harp',  prog: 46,  kind: 'pluck', win: 2.0, step: 5, rate: 32000, release: 0.5 },
      { name: 'Church Bells',    prog: 14,  kind: 'pluck', win: 3.2, step: 6, rate: 32000, release: 1.2 },
      { name: 'Timpani',         prog: 47,  kind: 'pluck', win: 1.6, step: 6, rate: 22050, release: 0.5 },
      { name: 'Concert Bass Drum', prog: 116, kind: 'pluck', win: 1.4, step: 6, rate: 22050, release: 0.4 },
      { name: 'Ethereal Vox',    prog: 54,  kind: 'pad', attack: 0.60, loop: 1.6, step: 5, rate: 22050, release: 0.9 },
      { name: 'Drone ganymed',   prog: 95,  kind: 'pad', attack: 1.20, loop: 2.2, step: 8, rate: 22050, release: 1.5 },
      { name: 'Ambient Wind',    prog: 122, kind: 'pad', attack: 1.50, loop: 2.4, step: 8, rate: 22050, release: 1.5 },
    ],
  },
};

/** The keys to sample: the song's own keys, at most `step` semitones apart. */
export function pickReps(keys, step) {
  const ks = [...new Set(keys)].sort((a, b) => a - b);
  const reps = [];
  let i = 0;
  while (i < ks.length) {
    const lo = ks[i], target = lo + Math.floor(step / 2);
    let best = lo;
    for (const k of ks) if (k >= lo && k <= lo + step && Math.abs(k - target) < Math.abs(best - target)) best = k;
    reps.push(best);
    while (i < ks.length && ks[i] <= lo + step) i++;
  }
  return reps;
}

/** The sampling plan for one track: each key gets its own slot on the timeline. */
export function ladder(track, keys) {
  const reps = pickReps(keys, track.step);
  const hold = track.kind === 'pad' ? track.attack + track.loop + 0.4 : Math.min(track.win, 2.0) * 0.5;
  const tail = track.kind === 'pad' ? 3.0 : track.win + 1.5;      // silence after the note: room for release and reverb
  const slot = hold + tail;
  return reps.map((key, i) => ({ key, start: 1.5 + i * slot, hold }));
}
