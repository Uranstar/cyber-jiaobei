const AudioEngine = window.AudioContext ?? window.webkitAudioContext;
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

// Original D pentatonic phrase. Each event is beat, MIDI pitch, and emphasis.
const phrase = [
  [0, 50, .65], [0, 62, .74], [1.5, 69, .42], [2.5, 71, .43], [3.5, 69, .45],
  [4, 57, .55], [4.5, 66, .7], [6, 64, .46], [7.5, 62, .38],
  [8, 57, .5], [8.5, 64, .66], [10, 66, .55], [11, 69, .45], [11.5, 74, .52],
  [12, 50, .62], [12.5, 71, .39], [13.5, 69, .50], [14.5, 66, .47], [15, 62, .4]
];
const responses = [
  [[0, 57, .9], [.21, 54, .75], [.47, 50, .84]],
  [[0, 62, .8], [.13, 66, .8], [.27, 69, .85], [.43, 74, .66]],
  [[0, 74, .65], [.10, 71, .56], [.25, 69, .72], [.41, 71, .45]]
];
const secondsPerBeat = 60 / 72;

export function makeSound() {
  let context, master, music, effects, musicEcho, effectsEcho, noise, timer;
  let musicOn = false;
  let effectsOn = true;
  let activeThrow = false;
  let nextPhrase = 0;
  let nextNote = 0;
  let duckUntil = 0;

  function bus() {
    const input = context.createGain();
    input.gain.value = 0;
    input.connect(master);
    const echo = context.createDelay(.5);
    echo.delayTime.value = .22;
    const returnGain = context.createGain();
    returnGain.gain.value = .25;
    echo.connect(returnGain).connect(input);
    return { input, echo };
  }

  function initialize() {
    context = new AudioEngine();
    master = context.createGain();
    master.gain.value = .85;
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -12;
    master.connect(compressor).connect(context.destination);
    ({ input: music, echo: musicEcho } = bus());
    ({ input: effects, echo: effectsEcho } = bus());
    noise = context.createBuffer(1, Math.ceil(context.sampleRate * .055), context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; ++i) samples[i] = Math.random() * 2 - 1;
  }

  function voice(frequency, at, volume, duration, destination, type = 'sine', attack = .005) {
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(.0001, at);
    envelope.gain.exponentialRampToValueAtTime(Math.max(.0002, volume), at + attack);
    envelope.gain.exponentialRampToValueAtTime(.0001, at + duration);
    oscillator.connect(envelope).connect(destination);
    oscillator.start(at);
    oscillator.stop(at + duration + .015);
  }

  function pluck(note, time, level, destination, echo) {
    const frequency = hz(note);
    const output = context.createGain();
    const wet = context.createGain();
    wet.gain.value = .38;
    output.connect(destination);
    output.connect(wet).connect(echo);
    voice(frequency, time, level * .48, 1.4, output, 'triangle', .009);
    voice(frequency * 2.002, time, level * .25, .62, output);
    voice(frequency * 3.01, time, level * .16, .23, output);
    voice(frequency * 4.08, time, level * .08, .11, output);
  }

  function schedule() {
    if (context?.state !== 'running' || document.hidden) return;
    const now = context.currentTime;
    if (!nextPhrase || nextPhrase + phrase[nextNote][0] * secondsPerBeat < now - .12) nextPhrase = now + .06 - phrase[nextNote][0] * secondsPerBeat;
    while (nextPhrase + phrase[nextNote][0] * secondsPerBeat < now + .27) {
      const [beat, note, weight] = phrase[nextNote];
      pluck(note, Math.max(now + .008, nextPhrase + beat * secondsPerBeat), .105 * weight, music, musicEcho);
      if (++nextNote === phrase.length) {
        nextNote = 0;
        nextPhrase += 16 * secondsPerBeat;
      }
    }
  }

  function updateMix() {
    if (!context) return;
    const now = context.currentTime;
    const idleLevel = musicOn && !document.hidden ? .8 : 0;
    const softLevel = idleLevel * .32;
    music.gain.cancelScheduledValues(now);
    music.gain.setTargetAtTime(activeThrow || now < duckUntil ? softLevel : idleLevel, now, .08);
    if (!activeThrow && now < duckUntil) music.gain.setTargetAtTime(idleLevel, duckUntil, .32);
    effects.gain.setTargetAtTime(effectsOn && !document.hidden ? .8 : 0, now, .035);
    if (musicOn && !document.hidden) {
      if (!timer) {
        schedule();
        timer = setInterval(schedule, 100);
      }
    } else if (timer) {
      clearInterval(timer);
      timer = undefined;
      nextPhrase = 0;
    }
  }

  document.addEventListener('visibilitychange', updateMix);

  return {
    supported: Boolean(AudioEngine),
    unlock() {
      if (!AudioEngine || (!effectsOn && !musicOn)) return;
      try {
        if (!context) initialize();
        if (context.state !== 'running') context.resume().then(updateMix).catch(() => {});
        updateMix();
      } catch (error) {
        console.warn('Audio unavailable:', error);
      }
    },
    music(enabled) {
      musicOn = enabled;
      updateMix();
    },
    effects(enabled) {
      effectsOn = enabled;
      updateMix();
    },
    begin() {
      activeThrow = true;
      updateMix();
    },
    impact(strength, cup) {
      if (!effectsOn || context?.state !== 'running' || document.hidden) return;
      const at = context.currentTime + .009;
      const force = strength ** .72;
      const body = (cup ? 266 : 219) * (.94 + strength * .12);
      voice(body, at, .19 * force, .16, effects, 'sine', .002);
      voice(body * 2.68, at, .126 * force, .09, effects, 'sine', .0015);
      voice(body * 4.42, at, .068 * force, .05, effects, 'sine', .0015);
      const source = context.createBufferSource();
      source.buffer = noise;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = cup ? 1320 : 1080;
      filter.Q.value = .82;
      const envelope = context.createGain();
      envelope.gain.setValueAtTime(.20 * force, at);
      envelope.gain.exponentialRampToValueAtTime(.0001, at + .043);
      source.connect(filter).connect(envelope).connect(effects);
      source.start(at);
      source.stop(at + .046);
    },
    result(index) {
      activeThrow = false;
      if (effectsOn && context?.state === 'running' && !document.hidden) {
        const start = context.currentTime + .045;
        duckUntil = start + 1.18;
        for (const [offset, note, weight] of responses[index]) {
          pluck(note, start + offset, .18 * weight, effects, effectsEcho);
        }
      }
      updateMix();
    }
  };
}
