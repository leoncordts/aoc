// Tiny static flecks behind the shop artwork, animated particles only during the opening.

export function dust(canvas, tint) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < 320; i++) {
    const x = Math.random() * 600,
      y = 50 + Math.random() * 535;
    const r = Math.random() ** 3 * 1.65 + .25;
    ctx.fillStyle = i % 4 ? tint : '#fff';
    ctx.globalAlpha = Math.random() * .55 * (.1 + y / 550);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
  }
}

class Sparks {

  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.items = [];
    this.frame = 0;
    this.step = this.step.bind(this);
  }

  clear() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.items = [];
    if (!this.ctx) return;
    this.ctx.resetTransform();
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  emit(start, color, kind, size) {
    if (!this.ctx) return;
    const seam = kind === 'foil',
      big = kind === 'apex' || kind === 'legacy';
    const n = seam ? 105 : big ? 154 : 49;
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, rect.width * dpr / 2, rect.height * dpr / 2);
    for (let i = 0; i < n; i++) {
      const t = i / n,
        angle = Math.random() * Math.PI * 2;
      const speed = (.3 + Math.random() ** 2 * 1.7) * size * (seam ? .63 : 1);
      const x = Math.cos(angle),
        y = Math.sin(angle);
      this.items.push({
        start: start + (seam ? t * 205 : Math.random() * 62),
        x: seam ? size * .54 * (t - .5) : x * size * .335,
        y: seam ? -size * .40 : y * size * .45,
        vx: seam ? speed * (Math.random() - .5) : x * speed,
        vy: seam ? -speed * Math.random() : y * speed,
        size: .55 + Math.random() ** 2 * (big ? 3.6 : 2),
        drag: 1.55 + Math.random(),
        g: seam ? size * 1.7 : size * .48,
        life: (.25 + Math.random() * .72) * (big ? 1.38 : 1),
        color: i % 5 === 0 ? '#fff' : kind === 'apex' && i % 2 ? '#ff8bdf' : color,
        line: i % 3 === 0
      });
    }
    if (!this.frame) this.frame = requestAnimationFrame(this.step);
  }

  step(now) {
    const ctx = this.ctx,
      c = this.canvas;
    ctx.clearRect(-c.width, -c.height, c.width * 2, c.height * 2);
    ctx.globalCompositeOperation = 'lighter';
    this.items = this.items.filter(p => {
      const s = (now - p.start) / 1000;
      if (s < 0) return true;
      if (s > p.life) return false;
      const d = (1 - Math.exp(-p.drag * s)) / p.drag,
        x = p.x + p.vx * d,
        y = p.y + p.vy * d + p.g * s * s;
      ctx.globalAlpha = (1 - s / p.life) ** 1.4;
      ctx.fillStyle = ctx.strokeStyle = p.color;
      if (p.line) {
        const streak = .026 * Math.exp(-p.drag * s);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - p.vx * streak, y - (p.vy + 2 * p.g * s) * streak);
        ctx.lineWidth = p.size * .51;
        ctx.stroke();
      } else {
        ctx.fillRect(x, y, p.size, p.size * Math.max(.2, Math.abs(Math.cos(s * 9))));
      }
      return true;
    });
    this.frame = this.items.length ? requestAnimationFrame(this.step) : 0;
  }
}

const tint = {
  std: '#c4d6e5',
  effect: '#bab6ff',
  legacy: '#f7bf5e',
  apex: '#75f6ec',
  anomaly: '#eb675d'
};
const ease = 'cubic-bezier(.16,.76,.19,1)';

export function isSpecial(type) {
  return ['legacy', 'apex', 'anomaly'].includes(type);
}

// React owns the card. Only animate its outer frame, leaving Card's own flip and tilt alone.

export function playPackScene(root, opening, index, done) {
  const {
    entries,
    from,
    angle,
    ink,
    sound
  } = opening;
  const {
    type
  } = entries[index].card;
  const rare = isSpecial(type);
  const glow = tint[type] || tint.std;
  const start = index === 0 ? 800 : 0;
  const lead = type === 'anomaly' ? 1000 : type === 'apex' ? 940 : rare ? 665 : 192;
  const hit = start + lead;
  const $ = name => root.querySelector('.bm-' + name);
  const sparks = new Sparks($('sparks'));
  const animations = [];
  const timers = [];
  function later(ms, fn) {
    timers.push(window.setTimeout(fn, ms));
  }
  function animate(element, frames, duration, delay = 0, easing = ease) {
    animations.push(element.animate(frames, {
      duration,
      delay,
      easing,
      fill: 'both'
    }));
  }
  function stop() {
    timers.forEach(clearTimeout);
    animations.forEach(a => a.cancel());
    sparks.clear();
    sound?.cut();
  }
  if (!index) {
    const foil = $('case');
    root.style.setProperty('--glow', ink);
    const dest = foil.getBoundingClientRect();
    const dx = from.x + from.width / 2 - dest.x - dest.width / 2,
      dy = from.y + from.height / 2 - dest.y - dest.height / 2;
    const last = entries.at(-1).card.type;
    const special = isSpecial(last) ? last : null;
    const arrival = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + (angle || 0) + 'deg) scale(' + from.height / dest.height + ')';
    animate(foil, [{
      transform: arrival,
      offset: 0,
      easing: ease
    }, {
      transform: 'scale(1.04) rotate(1deg)',
      offset: .38,
      easing: 'ease-in-out'
    }, {
      transform: 'scale(.966) rotate(-1.6deg)',
      offset: .62
    }, {
      transform: 'scale(.982) rotate(-1deg)',
      offset: .66
    }, {
      transform: 'scale(.96) rotate(-1.7deg)',
      offset: .71
    }, {
      transform: 'scale(.97) rotate(-.5deg)',
      offset: .80
    }, {
      transform: 'scale(.965) rotate(-1deg)',
      offset: .88
    }, {
      transform: 'scale(1.018)',
      offset: 1
    }], 670, 0, 'linear');
    animate($('shine'), [{
      backgroundPosition: '100% 0'
    }, {
      backgroundPosition: '0% 0'
    }], 440, 0, 'ease-in-out');
    animate($('seam'), [{
      transform: 'scaleX(0)',
      opacity: 0
    }, {
      transform: 'scaleX(.22)',
      opacity: 1,
      offset: .21
    }, {
      transform: 'scaleX(1)',
      opacity: 1,
      offset: .78
    }, {
      transform: 'scaleX(1.5)',
      opacity: 0
    }], 260, 426, 'linear');
    animate($('strip'), [{
      transform: 'translate(0) rotate(0)',
      opacity: 1
    }, {
      transform: 'translate(4%,-12%) rotate(9deg)',
      opacity: 1,
      offset: .3
    }, {
      transform: 'translate(42%,-75%) rotate(61deg) rotateX(90deg)',
      opacity: 0
    }], 554, 609, 'cubic-bezier(.21,.62,.44,1)');
    animate($('sleeve'), [{
      transform: 'translateY(0)',
      opacity: 1
    }, {
      transform: 'translateY(7%) rotate(-3deg)',
      opacity: 1,
      offset: .18
    }, {
      transform: 'translateY(140%) rotate(-18deg) rotateX(28deg)',
      opacity: .1
    }], 496, 639, 'cubic-bezier(.31,.02,.46,.99)');
    if (special) later(428, () => root.style.setProperty('--glow', tint[special]));
    sparks.emit(performance.now() + 426, tint[special] || ink, 'foil', dest.height);
    animate($('aura'), [{
      opacity: .4,
      transform: 'scale(.55)'
    }, {
      opacity: 1,
      transform: 'scale(1.35)',
      offset: .29
    }, {
      opacity: .75,
      transform: 'scale(1)'
    }], 612, 482);
    animate(foil, [{
      opacity: 1
    }, {
      opacity: 0
    }], 70, 1070);
  }
  root.querySelectorAll('.bm-plate').forEach(plate => animate(plate, [{
    opacity: 0
  }, {
    opacity: .74
  }], 248, start));
  if (index) {
    animate($('leaving'), [{
      transform: 'none',
      opacity: 1
    }, {
      transform: 'translateX(-104%) rotate(-12deg) rotateY(-40deg) scale(.8)',
      opacity: 0
    }], 235);
  }
  try {
    if (index) sound?.begin(sound.ctx.currentTime + .01);else sound?.open(sound.ctx.currentTime + .012, isSpecial(entries.at(-1).card.type));
    sound?.card(start / 1000, type, index, lead / 1000);
  } catch {
    sound?.cut();
  }
  later(start, () => root.style.setProperty('--glow', glow));
  if (rare) {
    animate($('clue'), [{
      opacity: 0,
      transform: 'translateY(8px)'
    }, {
      opacity: 1,
      transform: 'translateY(0)'
    }], 140, start + lead * .4);
    animate($('mark'), [{
      transform: 'scale(.78)'
    }, {
      transform: 'scale(1.05)'
    }], lead, start);
    animate($('etch'), [{
      transform: 'rotate(-29deg)'
    }, {
      transform: 'rotate(29deg)'
    }], lead, start, 'ease-out');
  }
  // The card is edge-on 74 ms before impact. Its front locks into place on the downbeat.
  const length = lead + 342;
  // Two independent faces avoid flattening a preserve-3d layer during an opacity fade.
  const edge = (lead - 74) / length;
  animate($('back'), [{
    transform: 'translateY(8%) scale(.71) rotateY(34deg)',
    opacity: 0,
    offset: 0,
    easing: ease
  }, {
    transform: 'translateY(0) scale(.96) rotateY(0deg)',
    opacity: 1,
    offset: (lead - 154) / length
  }, {
    transform: 'scale(.92) rotateY(-90deg)',
    opacity: 1,
    offset: edge
  }, {
    transform: 'scale(.92) rotateY(-91deg)',
    opacity: 0,
    offset: edge + .001
  }, {
    transform: 'scale(.92) rotateY(-91deg)',
    opacity: 0,
    offset: 1
  }], length, start, 'linear');
  animate($('front'), [{
    transform: 'scale(.92) rotateY(90deg)',
    offset: 0
  }, {
    transform: 'scale(1.054) rotateY(-1deg)',
    offset: 74 / 416,
    easing: ease
  }, {
    transform: 'scale(1) rotateY(0deg)',
    offset: 1
  }], 416, hit - 74, 'linear');
  animate($('sheen'), [{
    opacity: 0,
    transform: 'translateX(-98%)'
  }, {
    opacity: .83,
    offset: .43
  }, {
    opacity: 0,
    transform: 'translateX(100%)'
  }], rare ? 810 : 442, hit, 'ease-in-out');
  if (rare) {
    animate($('word'), [{
      opacity: 0,
      transform: 'scale(.78)'
    }, {
      opacity: .44,
      transform: 'scale(1.03)',
      offset: .22
    }, {
      opacity: .17,
      transform: 'scale(1)'
    }], 880, hit - 40);
  }
  animate($('rays'), [{
    opacity: 0,
    transform: 'scale(.7) rotate(-5deg)'
  }, {
    opacity: rare ? .22 : .09,
    transform: 'scale(.97)',
    offset: .16
  }, {
    opacity: 0,
    transform: 'scale(1.2) rotate(9deg)'
  }], rare ? 1400 : 615, hit - 54);
  sparks.emit(performance.now() + hit, glow, type, $('deck').getBoundingClientRect().height);
  later(hit + 138, done);
  return stop;
}
