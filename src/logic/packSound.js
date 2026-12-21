import { getPackOutput } from './audio';
let player;

// Called on the opening gesture. Unsupported audio must never block a purchase.

export function getPackSound(muted) {
  try {
    const output = getPackOutput();
    player ??= new PackSound(output);
    player.mute(muted);
    return player;
  } catch {
    return null;
  }
}

// All events are in seconds on the same AudioContext clock. One disposable gain bus per reveal.

class PackSound {

  constructor(output) {
    const ctx = output.context;
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = .93;
    this.master.connect(output);
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    this.impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.35), ctx.sampleRate);
    for (let side = 0; side < 2; side++) {
      const room = this.impulse.getChannelData(side);
      let low = 0;
      for (let i = Math.round(.022 * ctx.sampleRate); i < room.length; i++) {
        low = .37 * (Math.random() * 2 - 1) + .63 * low;
        room[i] = low * Math.exp(-6 * i / room.length);
      }
    }
  }

  mute(value) {
    this.master.gain.setTargetAtTime(value ? 0 : .93, this.ctx.currentTime, .009);
  }

  cut() {
    if (!this.bus) return;
    const t = this.ctx.currentTime;
    this.bus.gain.setTargetAtTime(0, t, .006);
    for (const n of this.sources) n.stop(t + .035);
    this.bus = null;
  }

  begin(t) {
    this.cut();
    const c = this.ctx;
    this.base = t;
    this.sources = [];
    this.bus = c.createGain();
    this.bus.connect(this.master);
    this.room = c.createConvolver();
    this.room.buffer = this.impulse;
    const wet = c.createGain();
    wet.gain.value = .28;
    this.room.connect(wet).connect(this.bus);
  }

  route(source, out, at, duration, amp, attack, pan, send) {
    const t = this.base + at,
      c = this.ctx;
    const env = c.createGain(),
      g = env.gain;
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(amp, t + attack);
    g.exponentialRampToValueAtTime(.00005, t + duration);
    out.connect(env);
    const lr = c.createStereoPanner();
    lr.pan.value = pan;
    env.connect(lr).connect(this.bus);
    if (send) lr.connect(this.room);
    if (source.buffer) source.start(t, Math.random() * .38);else source.start(t);
    source.stop(t + duration + .01);
    this.sources.push(source);
  }

  tone(at, start, end, duration, amp, attack = .003, pan = 0, send = false) {
    const src = this.ctx.createOscillator(),
      t = this.base + at;
    src.frequency.setValueAtTime(start, t);
    src.frequency.exponentialRampToValueAtTime(end, t + Math.min(duration * .58, .22));
    this.route(src, src, at, duration, amp, attack, pan, send);
  }

  air(at, start, end, duration, amp, attack = .002, pan = 0, q = .65, send = false) {
    const src = this.ctx.createBufferSource(),
      filter = this.ctx.createBiquadFilter(),
      t = this.base + at;
    src.buffer = this.noise;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(start, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + duration * .76);
    src.connect(filter);
    this.route(src, filter, at, duration, amp, attack, pan, send);
  }

  lock(at, freq, amp, pan) {
    this.tone(at, 430, 210, .049, .18 * amp, .001, pan);
    this.air(at, 3600, 1100, .065, .30 * amp, .001, pan);
    for (const [i, ratio] of [1, 1.52, 2.77].entries()) this.tone(at + i * .001, freq * ratio, freq * ratio * .995, .16 - i * .035, amp * .072 / (1 + i), .001, pan, true);
  }

  strike(at, depth = 1) {
    this.tone(at, 132, 44, .64, .34 * depth, .005);
    this.tone(at + .004, 230, 92, .21, .19 * depth, .004, 0, true);
    this.air(at + .002, 630, 86, .49, .42 * depth, .002, -.04, 1.9, true);
    this.air(at, 1500, 118, .49, .35 * depth, .003, 0, .7, true);
    this.air(at, 4400, 2000, .082, .14 * depth);
  }
  // A low string-like bed with slow attack and slightly drifting harmonics.

  bloom(at, root, volume, length) {
    const c = this.ctx,
      beat = this.base + at;
    for (const [i, ratio] of [1, 1.004, 1.498, 2, 2.003, 2.997, 4.006, 5.996, 8.01].entries()) {
      const osc = c.createOscillator(),
        gain = c.createGain(),
        pan = c.createStereoPanner();
      const t = beat + .012 * i;
      const f = ratio * root,
        amp = volume / (1 + ratio * .67);
      osc.frequency.setValueAtTime(f * (i % 2 ? .978 : 1.021), t);
      osc.frequency.exponentialRampToValueAtTime(f, t + .16);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(amp, t + .085 + i * .013);
      gain.gain.linearRampToValueAtTime(amp * .65, t + length * .32);
      gain.gain.exponentialRampToValueAtTime(.0001, t + length);
      pan.pan.value = (i % 2 ? 1 : -1) * .52;
      osc.connect(gain).connect(pan).connect(this.bus);
      pan.connect(this.room);
      osc.start(t);
      osc.stop(t + length + .02);
      this.sources.push(osc);
    }
  }

  open(t, special) {
    this.begin(t);
    this.lock(0, 1130, .88, 0);
    this.air(.01, 410, 1900, .44, .17, .13, -.15);
    this.tone(.01, 57, 81, .50, .19, .19);
    this.bloom(.012, 73.42, .067, .732);
    this.lock(.25, 947, .67, -.39);
    this.lock(.33, 1421, .73, .40);
    // Fine, irregular foil transients travelling across the stereo field.
    this.air(.28, 850, 8600, .42, .13, .22, .07);
    for (let i = 0; i < 26; i++) {
      const u = i / 26,
        at = .428 + u * .199 + Math.random() * .005;
      this.air(at, 2800 + Math.random() * 4900, 1100, .014 + .02 * Math.random(), .22 + .24 * Math.random(), .001, u * 1.4 - .7, 1.15);
      if (i % 3 === 0) this.air(at, 1020 + Math.random() * 1600, 310, .051, .23, .001, u * 1.4 - .7, 1.2);
      if (i % 4 === 0) this.tone(at, 670 + u * 1000, 190, .039, .065, .001, u - .5);
    }
    this.strike(.64, .82);
    this.air(.644, 4300, 220, .61, .23, .012, .27, .68, true);
    this.air(.68, 1540, 480, .52, .24, .055, -.33);
    if (special) {
      this.bloom(.632, 98, .085, .89);
      this.tone(.65, 196, 196, .68, .066, .032, -.28, true);
      this.tone(.68, 293.66, 293.66, .61, .044, .024, .28, true);
    }
  }

  card(at, kind, index, delay) {
    const anomaly = kind === 'anomaly';
    const apex = kind === 'apex',
      special = apex || anomaly || kind === 'legacy';
    const hit = at + delay;
    this.air(at, 910, 4100, .24, .15, .062, -.25);
    this.lock(at + .019, 810 + index * 85, .48, .12);
    if (special) {
      const length = delay - .10;
      this.air(at + .07, 340, 3400, length - .06, .094, length - .14, 0, .9, true);
      this.tone(at + .056, 98, 146.83, length, .076, .08);
      this.tone(at + .037, 73.4, 110, length, .105, length - .10);
      this.tone(at + .11, 293.66, 293.66, length - .07, .059, .11, -.26, true);
      if (apex) {
        this.tone(at + .18, 440, 440, .47, .045, .105, .32, true);
        this.lock(at + .37, 1470, .32, .24);
      }
      if (anomaly) {
        this.strike(hit, .9);
        this.bloom(hit, 55, .14, 1.65);
        this.tone(hit + .07, 311, 277, 1.1, .10, .02, -.3, true);
        this.tone(hit + .12, 294, 219, .92, .075, .016, .3, true);
        return;
      }
      this.strike(hit, apex ? 1 : .8);
      this.bloom(hit, apex ? 73.416 : 98, apex ? .163 : .124, apex ? 2.16 : 1.52);
      this.air(hit + .042, 4990, 1220, 1.15, .053, .085, .26, 1.65, true);
      // Fifth, third and high ninth. Let the attack clear before the bright overtones.
      const chord = apex ? [73.416, 146.83, 220, 369.99, 554.37, 659.26, 880] : [98, 196, 293.66, 493.88, 587.33];
      chord.forEach((f, i) => {
        const pan = (i % 2 ? .24 : -.24) * Math.min(i, 1);
        const ring = hit + Math.max(0, i - 1) * .036;
        this.tone(ring, f, f, apex ? 1.54 : 1.04, .115 / (1 + .24 * i), .018, pan, true);
        this.tone(ring + .008, f * 2.006, f * 2.002, .86, .036 / (1 + .3 * i), .008, -pan, true);
      });
      const bells = apex ? [1174.66, 1318.51, 1760, 2217.46] : [987.77, 1174.66];
      bells.forEach((f, i) => this.tone(hit + .135 + i * .068, f, f, .68, .032, .004, i % 2 ? .5 : -.5, true));
    } else {
      const note = [392, 493.88, 587.33, 739.99, 880][index % 5];
      this.strike(hit, .49);
      this.bloom(hit, note / 4, .074, .73);
      this.tone(hit + .01, note, note, .46, .115, .006, .04, true);
      this.tone(hit + .031, note * 1.502, note * 1.5, .36, .076, .003, -.18, true);
      this.tone(hit + .053, note * 2, note * 2, .24, .034, .002, .22, true);
    }
  }
}
