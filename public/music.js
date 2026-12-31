// Original background loop for Deep Cut, played note by note in the browser: no audio files.
// 16 bars at 84 bpm: a soft pad, a round bass, a plucked chip arpeggio and a sparse lead that enters halfway.
const BEAT = 60 / 84, BAR = BEAT * 4, hz = midi => 440 * 2 ** ((midi - 69) / 12);
const CHORDS = [[50, 57, 61, 64, 66], [47, 57, 59, 62, 66], [43, 55, 59, 62, 66], [45, 55, 59, 61, 64], [50, 57, 61, 64, 66], [42, 57, 61, 64, 66], [43, 55, 59, 62, 66], [45, 57, 62, 64, 67]]; // Dmaj9 Bm7 Gmaj7 A9 Dmaj9 F#m7 Gmaj7 A7sus
const ARP = [1, 2, 3, 4, 3, 2, 4, 3];
const LEAD = { 8: [[0, 78, 1.5], [2, 76, 1], [3, 73, 1]], 9: [[0, 74, 3]], 10: [[0, 71, 1], [1, 74, 1], [2, 78, 2]], 11: [[0, 76, 3]], 12: [[0, 81, 1.5], [2, 78, 1], [3, 76, 1]], 13: [[0, 73, 2.5]], 14: [[0, 74, 1], [1, 76, 1], [2, 78, 1.5]], 15: [[0, 76, 1], [1.5, 74, 2.5]] };
export const LOOP_BARS = 16;

export class Music {
  constructor(ac, output, volume = .7) {
    this.ac = ac; this.bar = 0; this.next = 0;
    this.gain = ac.createGain(); this.gain.gain.value = volume;
    this.water = ac.createBiquadFilter(); this.water.type = 'lowpass'; this.water.frequency.value = 5000;
    this.water.connect(this.gain); this.gain.connect(output);
    const echo = ac.createDelay(1), back = ac.createGain(); echo.delayTime.value = BEAT * .75; back.gain.value = .32;
    this.send = ac.createGain(); this.send.gain.value = .35; this.send.connect(echo); echo.connect(back); back.connect(echo); echo.connect(this.water);
  }
  note(type, midi, at, length, volume, { attack = .01, echo = false, detune = 0 } = {}) {
    const osc = this.ac.createOscillator(), env = this.ac.createGain();
    osc.type = type; osc.frequency.value = hz(midi); osc.detune.value = detune;
    env.gain.setValueAtTime(0, at); env.gain.linearRampToValueAtTime(volume, at + attack); env.gain.setTargetAtTime(0, at + Math.max(attack, length * .6), length * .18);
    osc.connect(env); env.connect(this.water); if (echo) env.connect(this.send);
    osc.start(at); osc.stop(at + length * 1.6 + attack);
  }
  playBar(n, at) {
    const bar = n % LOOP_BARS, chord = CHORDS[bar % 8];
    for (const m of chord.slice(1)) this.note('triangle', m, at, BAR, .045, { attack: .7, detune: m % 2 ? 5 : -5 });
    this.note('sine', chord[0] - 12, at, BEAT * 2, .2, { attack: .03 }); this.note('sine', chord[0] - 5, at + BEAT * 2.5, BEAT * 1.2, .13, { attack: .03 });
    ARP.forEach((k, i) => this.note('square', chord[k] + 12, at + i * BEAT / 2, .22, i % 4 ? .018 : .026, { echo: true }));
    for (const [beat, midi, length] of LEAD[bar] || []) this.note('triangle', midi, at + beat * BEAT, length * BEAT, .075, { attack: .04, echo: true });
  }
  start() {
    if (this.timer) return;
    this.next = this.ac.currentTime + .15;
    const fill = () => { // stays a little ahead of the clock; a sleeping tab picks up where it left off
      if (this.next < this.ac.currentTime) this.next = this.ac.currentTime + .1;
      while (this.next < this.ac.currentTime + 1.5) { this.playBar(this.bar++, this.next); this.next += BAR; }
    };
    fill(); this.timer = setInterval(fill, 400);
  }
  /** The deeper the dive, the more muffled the music. */
  depth(metres) { this.water.frequency.setTargetAtTime(Math.max(900, 5000 * .9985 ** (metres / 3)), this.ac.currentTime, .8); }
}
