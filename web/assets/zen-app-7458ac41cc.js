/* The stroke mantra: a breath-paced meditation built on the pre-shot routine.
 *
 * One mantra, one word per step of the routine. A new player starts with four
 * words; every module adds one, so the words learned at level 1 are the same
 * words a level-7 player says on the hill:
 *
 *   Three ahead · See · Choose · Step · Soft · Pause · Through · Stay · Truth
 *
 * Breathing is fixed at six a minute (5 s in, 5 s out). Every section starts on
 * an in-breath, and every mantra word lands on an out-breath.
 *
 * The Inner Game layer (after Gallwey's The Inner Game of Tennis): Self 1 is the
 * voice that instructs and judges, Self 2 is the body that plays. The words give
 * Self 1 one small job; the lines ask for noticing, pictures and description,
 * never correction or grading.
 *
 * Three modes, all built from the same timeline data:
 *   session  5:00, arrive → body → one shot, word by word → physics → mantra → chalk anchor
 *   reset    1:00, two breaths, the mantra three times, "next shot"
 *   pacer    endless breathing ring, one mantra word per out-breath
 * "Eyes closed" runs the session with a black screen: sound and voice only.
 *
 * Voice is pre-recorded: one clip per line in static/voice/<voice>/NN.mp3, with
 * static/voice/manifest.json listing the lines in order (Cillian or Isabella,
 * ElevenLabs via Higgsfield; scripts/README in that folder says how to redo it).
 * A line with no clip is shown as a caption only. The script
 * panel prints the exact lines and timings, so a real voice can be recorded later.
 * Sound is generated with Web Audio: a low drone, a breath swell, ball clicks, a bell.
 * The table animation is drawn from time alone, so pause, resume and restart are exact.
 */
(function () {
  const root = document.querySelector('[data-zen]');
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => Array.from(root.querySelectorAll(s));

  const BREATH = 10;            // seconds per breath
  const HALF = BREATH / 2;      // in for 5, out for 5
  const STORE = 'amsty.zen';
  // the stroke being practised; set properly by applyShot() further down
  let SHOT = { tc: 0.6, hasOB: true, tip: { x: 0, y: 0 }, pace: 3, tipText: 'Centre', goal: '', name: 'Cut' };

  // ------------------------------------------------------------------ content
  const WORDS = {
    three:   { word: 'Three ahead', line: 'Before this ball, see the next three.' },
    see:     { word: 'See',     line: 'Look from behind the white. Then from behind the 1, to the pocket. Come back.', two: 'Behind the 1: ghost ball, 1 and pocket in a line. Then come back.' },
    choose:  { word: 'Choose',  line: 'Picture where the white stops. Let that pick the pace.' },
    step:    { word: 'Step',    line: "Step into the line. Don't fix it once you're down." },
    soft:    { word: 'Soft',    line: 'Soft grip on the cue. Easy practice strokes.' },
    pause:   { word: 'Pause',   line: 'Notice the back of the stroke. Just notice.' },
    through: { word: 'Through', line: 'Eyes on the contact point. Let the arm go.' },
    stay:    { word: 'Stay',    line: 'Stay down. Watch it finish.' },
    truth:   { word: 'Truth',   line: 'Say what happened. Thin, thick, fast, slow.' },
  };

  const LEVELS = [
    { name: 'Foundation', words: ['see', 'step', 'through', 'stay'], adds: 'See · Step · Through · Stay',
      skill: 'Stance, bridge, a straight stroke, staying down.',
      physics: 'The ball goes where the stroke sends it.',
      drill: 'Stop shot: white mid-table, object ball straight in. Ten in a row with the white stopping dead.',
      inner: 'Self 1 talks, Self 2 plays. The four words keep the talker busy so your arm can do the work.' },
    { name: 'Routine', words: ['see', 'step', 'pause', 'through', 'stay'], adds: 'Pause',
      skill: 'The same steps, in the same order, in about the same seconds, every shot.',
      physics: 'Most misses start at the back of the stroke: a rushed transition turns the cue.',
      drill: 'Time ten routines on your phone. Aim for less than two seconds between the slowest and the fastest.',
      inner: 'Back · Hit: in practice, say "back" when the cue stops at the back and "hit" when the tip meets the white. Nothing else.' },
    { name: 'Pace', words: ['see', 'choose', 'step', 'pause', 'through', 'stay'], adds: 'Choose',
      skill: 'Speed is a decision, made standing up, before you get down.',
      physics: 'Pace decides where the white ends up far more than spin does.',
      drill: 'Speed ladder: lag the white to the first diamond, then the second, up to the far rail. Start over on any miss.',
      inner: 'Picture, not instruction: see the white stopping on its spot, then let the arm find the speed. No "hit it softer".' },
    { name: 'Angles', words: ['see', 'choose', 'step', 'pause', 'through', 'stay'], adds: '"See" becomes two looks', two: true,
      skill: 'Read the object ball line, then the cue ball line, before every shot.',
      physics: 'Stun: the white leaves at 90° to the object ball. Roll: about 30° off the aim line, for ¼ to ¾ ball cuts.',
      drill: 'Tangent drill: stun a half-ball cut and mark where the white meets the rail. Roll the same shot and mark it again.',
      inner: 'Watch the contact point on the object ball the way a tennis player watches the seams. Your last look goes there.' },
    { name: 'Feel', words: ['see', 'choose', 'step', 'soft', 'pause', 'through', 'stay'], adds: 'Soft', two: true,
      skill: 'Grip pressure, tempo and a smooth transition.',
      physics: 'A tight grip steers the cue. A loose one lets it swing straight, like a pendulum.',
      drill: 'Grip at 2 out of 10. Twenty practice strokes with your eyes closed, feeling only the swing.',
      inner: 'Awareness, not correction: just notice where the tip goes. Change comes from noticing, not from orders.' },
    { name: 'Acceptance', words: ['see', 'choose', 'step', 'soft', 'pause', 'through', 'stay', 'truth'], adds: 'Truth: "the table tells the truth"', two: true,
      skill: 'A reset that takes one breath, whatever the last shot did.',
      physics: 'Slow cuts throw the object ball a little. Side spin squirts the white off line. Allow for it, then let it go.',
      drill: 'After any miss: one breath, say "truth", chalk, sit down. No replaying it.',
      inner: 'Describe, don\'t judge: "thin, white went left, too firm" is useful. "Stupid miss" is Self 1 talking.' },
    { name: 'Pattern & pressure', words: ['three', 'see', 'choose', 'step', 'soft', 'pause', 'through', 'stay', 'truth'], adds: 'Three ahead', two: true,
      skill: 'Position zones, safeties, the same routine on the hill.',
      physics: 'Position is a zone, not a spot. Pick the side of the ball that leaves the next angle.',
      drill: 'Balls 1, 2, 3, ball in hand: run them, white in a zone each time. Then again as if it is hill-hill, same routine, same seconds.',
      inner: 'Your opponent is your partner in the challenge. Their best run is what makes you play your best.' },
  ];

  const PHYSICS_LINES = {
    basic: [
      'The ball goes where the stroke sends it.',
      'The voice that gives orders can rest. Your arm already knows.',
      'A straight stroke makes a straight shot. Nothing more to it.',
      'Speed is a picture. See the white stop, and let it.',
      'If it misses, just notice where it went.',
      'Breathe. The white is just a ball.',
    ],
    angles: [
      'Hit with no spin, the white leaves at ninety degrees. The tangent line.',
      'Let it roll, and it bends off about thirty degrees.',
      "Don't tell your arm the angle. Show it the picture.",
      'Speed changes the path. Choose the pace, and the angle follows.',
      'Watch the contact point. Trust the rest.',
    ],
    pro: [
      'Ninety degrees for stun. About thirty for roll. You already know.',
      'Slow cuts throw the ball. Side spin squirts the white. Allow for it, then let it go.',
      "The table doesn't care about the score. Neither does the stroke.",
      'A miss is information. Describe it, and reset.',
      'Pressure is Self 1 getting loud. Give it a word and play.',
    ],
  };

  // ----------------------------------------------------------------- timeline
  // A timeline is { dur, ev: [{t, say?, word?, sfx?}], scenes: [{from, to, kind, ...}] }.
  function build(level, mode, eyes) {
    const L = LEVELS[level - 1];
    const keys = L.words;
    const words = keys.map((k) => WORDS[k].word);
    const ev = [];
    const scenes = [];
    const say = (t, text) => ev.push({ t, say: text });
    const sfx = (t, s) => ev.push({ t, sfx: s });
    const scene = (from, to, kind, extra) => scenes.push(Object.assign({ from, to, kind }, extra || {}));
    const mantra = words.join('. ') + '.';

    function shotEvents(from) {
      keys.forEach((k, i) => {
        const t0 = from + i * BREATH;
        const W = WORDS[k];
        let line = W.line;
        if (k === 'see' && L.two) line = W.two;
        if (k === 'through' && !keys.includes('pause')) line = 'Eyes on the contact point. Smooth, and through.';
        sfx(t0 + 0.2, 'tick');
        say(t0 + 0.5, line);
        ev.push({ t: t0 + HALF, say: W.word + '.', word: W.word });
        if (k === 'through' && SHOT.hasOB) sfx(t0 + 5 + SHOT.tc, 'click');
      });
    }

    if (mode === 'pacer') return { dur: Infinity, ev, scenes: [{ from: 0, to: Infinity, kind: 'pacer' }], words, keys, L };

    if (mode === 'shot') {
      // one shot, standing to impact: one word per breath
      const end = keys.length * BREATH + 3;
      sfx(0, 'bell');
      scene(0, end, 'shot');
      shotEvents(0);
      sfx(end - 2, 'bell');
      return finish({ dur: end, ev, scenes, words, keys, L });
    }

    if (mode === 'reset') {
      sfx(0, 'bell');
      scene(0, 20, 'breathe');
      say(0.5, 'One minute. In for five.');
      say(5.2, 'Out for five.');
      say(10.5, 'Again. In.');
      say(15.2, 'And out.');
      scene(20, 50, 'mantra', { rounds: [25, 35, 45] });
      say(20.5, 'Your routine.');
      [25, 35, 45].forEach((t) => { ev.push({ t, say: mantra, until: 50 }); sfx(t, 'click'); });
      scene(50, 60, 'breathe', { label: 'Next shot' });
      say(50.5, 'Chalk up.');
      say(53, 'The table tells the truth.');
      say(56.5, 'Next shot.');
      sfx(58.5, 'bell');
      return finish({ dur: 60, ev, scenes, words, keys, L });
    }

    // the five-minute session
    const n = keys.length;
    const shotFrom = 90, shotTo = 90 + BREATH * n;
    sfx(0, 'bell');
    scene(0, 40, 'breathe');
    say(1, eyes ? 'Close your eyes. Sit tall. Let your hands rest.' : 'Let your eyes rest on the ring. Sit tall. Let your hands rest.');
    say(10.5, 'Breathe in for five.');
    say(15.2, 'And out for five.');
    say(20.5, 'In. The room gets quiet.');
    say(25.2, 'Out. The noise stays outside.');
    say(31, 'Nothing to fix. Just notice.');

    scene(40, shotFrom, 'breathe', { label: 'Body' });
    say(40.5, 'Feel your feet, flat, like your stance.');
    say(50.5, 'Soften the knee you bend at the table.');
    say(60.5, 'Let your shoulders drop. Unclench your jaw.');
    say(70.5, 'Your grip hand. Loose enough that the cue could slide back.');
    say(80.5, 'Your bridge hand: still, heavy, flat on the cloth.');
    say(85.5, 'Picture one shot. A cut into the corner.');

    scene(shotFrom, shotTo, 'shot');
    shotEvents(shotFrom);

    scene(shotTo, 240, 'physics');
    const tier = level >= 6 ? 'pro' : level >= 4 ? 'angles' : 'basic';
    const plines = PHYSICS_LINES[tier].slice();
    if (level === 7) plines.splice(4, 0, 'Three balls ahead. One shot at a time.');
    plines.forEach((line, i) => { const t = shotTo + 0.5 + i * BREATH; if (t < 236) say(t, line); });
    // the physics replay clicks on contact, every 20 s
    for (let t = shotTo; t < 240; t += 2 * BREATH) sfx(t + 2.35, 'click');

    scene(240, 270, 'mantra', { rounds: [245, 255, 265] });
    say(240.5, 'Now the mantra. Give the busy voice these words.');
    [245, 255, 265].forEach((t) => { ev.push({ t, say: mantra, until: 270 }); sfx(t, 'tick'); });

    scene(270, 300, 'breathe', { label: 'Chalk' });
    say(270.5, 'Now picture the chalk in your hand.');
    say(276, 'Every time you chalk, this calm comes back.');
    say(282, 'This is where the routine starts.');
    say(288, eyes ? 'When you are ready, open your eyes.' : 'When you are ready, look up.');
    say(294, 'Next shot.');
    sfx(297, 'bell');
    return finish({ dur: 300, ev, scenes, words, keys, L });
  }
  function finish(tl) { tl.ev.sort((a, b) => a.t - b.t); return tl; }

  // ------------------------------------------------------------------- audio
  const Snd = {
    ctx: null, master: null, droneGain: null, noiseGain: null, noiseFilter: null, on: true,
    ensure() {
      if (this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      const ctx = this.ctx = new AC();
      this.master = ctx.createGain(); this.master.gain.value = 0; this.master.connect(ctx.destination);
      // drone: root, fifth and a sub-octave, warm and low
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520;
      this.droneGain = ctx.createGain(); this.droneGain.gain.value = 0.05;
      lp.connect(this.droneGain); this.droneGain.connect(this.master);
      [[110, 0.5], [164.8, 0.28], [55, 0.45], [110.4, 0.25]].forEach(([f, g]) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const og = ctx.createGain(); og.gain.value = g; o.connect(og); og.connect(lp); o.start();
      });
      // breath: soft filtered noise that swells with the ring
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < d.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      this.noiseFilter = ctx.createBiquadFilter(); this.noiseFilter.type = 'bandpass'; this.noiseFilter.frequency.value = 600; this.noiseFilter.Q.value = 0.6;
      this.noiseGain = ctx.createGain(); this.noiseGain.gain.value = 0;
      src.connect(this.noiseFilter); this.noiseFilter.connect(this.noiseGain); this.noiseGain.connect(this.master); src.start();
      return ctx;
    },
    start() {
      const ctx = this.ensure(); if (!ctx) return;
      ctx.resume();
      this.master.gain.cancelScheduledValues(ctx.currentTime);
      this.master.gain.setTargetAtTime(this.on ? 0.9 : 0, ctx.currentTime, 0.6);
    },
    stop() {
      if (!this.ctx) return;
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    },
    mute(on) { this.on = on; if (this.ctx && running) this.start(); },
    duck(at, dur) {
      if (!this.ctx) return;
      const g = this.droneGain.gain;
      this.duckUntil = Math.max(this.duckUntil || 0, at + dur + 1.5);
      g.setTargetAtTime(0.025, at, 0.25);
      g.setTargetAtTime(0.05, at + dur, 0.8);
    },
    breath(b, inhale) {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.noiseGain.gain.setTargetAtTime(0.012 + 0.05 * b, now, 0.15);
      this.noiseFilter.frequency.setTargetAtTime(inhale ? 520 + 500 * b : 380 + 300 * b, now, 0.2);
      if (now > (this.duckUntil || 0)) this.droneGain.gain.setTargetAtTime(0.04 + 0.025 * b, now, 0.3);
    },
    click(level) {
      const ctx = this.ctx; if (!ctx || !this.on) return;
      const t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(3100, t); o.frequency.exponentialRampToValueAtTime(2200, t + 0.05);
      const g = ctx.createGain(); g.gain.setValueAtTime(level || 0.35, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.09);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 0.1);
    },
    bell() {
      const ctx = this.ctx; if (!ctx || !this.on) return;
      const t = ctx.currentTime;
      [[392, 0.22], [784, 0.1], [1082, 0.07], [2117, 0.03]].forEach(([f, a]) => {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 6);
        o.connect(g); g.connect(this.master); o.start(t); o.stop(t + 6.1);
      });
    },
  };

  // ------------------------------------------------------------------- voice
  // Recorded clips, played through Web Audio so they keep time with the session.
  // One line at a time: a line that comes while another is playing waits for it,
  // up to MAX_WAIT; past that it is dropped (the caption still shows). A mantra
  // round that would run past its section's end is skipped.
  const ROOT = (document.querySelector('meta[name="site-root"]') || {}).content || './';
  const VOICES = ['isabella', 'cillian'];
  const MAX_WAIT = 3.5;
  const Voice = {
    who: 'isabella', index: null, buf: {}, out: null, live: [], busyUntil: 0,
    key: (t) => String(t).trim().replace(/\.$/, ''),
    async manifest() {
      if (this.index) return this.index;
      try {
        // an embedding page can hand over the manifest (with its own file names) as window.ZEN_VOICE
        const m = window.ZEN_VOICE || await (await fetch(ROOT + 'static/voice/manifest.json')).json();
        this.index = {}; this.dur = { isabella: m.isabella, cillian: m.cillian };
        m.lines.forEach((t, i) => { this.index[this.key(t)] = i; });
      } catch (e) { this.index = {}; this.dur = {}; }
      return this.index;
    },
    url(i) {
      const f = window.ZEN_VOICE && window.ZEN_VOICE.files;
      if (f && f[this.who] && f[this.who][i]) return f[this.who][i];
      return `${ROOT}static/voice/${this.who}/${String(i).padStart(2, '0')}.mp3`;
    },
    async load(i) {
      const k = this.who + i;
      if (!this.buf[k]) {
        const ctx = Snd.ensure(); if (!ctx) return null;
        this.buf[k] = fetch(this.url(i)).then((r) => r.arrayBuffer()).then((a) => ctx.decodeAudioData(a)).catch(() => null);
      }
      return this.buf[k];
    },
    // fetch every clip the timeline will need, so playback starts on time
    async prefetch(texts) {
      if (this.who === 'off') return;
      const idx = await this.manifest();
      texts.forEach((t) => { const i = idx[this.key(t)]; if (i != null) this.load(i); });
    },
    async say(text, until, atElapsed) {
      if (this.who === 'off') return;
      const idx = await this.manifest();
      const i = idx[this.key(text)];
      if (i == null) return;
      const buf = await this.load(i);
      const ctx = Snd.ctx;
      if (!buf || !ctx || !running) return;
      if (!this.out) { this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(ctx.destination); }
      const now = ctx.currentTime;
      const startAt = Math.max(now, this.busyUntil);
      const wait = startAt - now;
      if (wait > MAX_WAIT) return;
      if (until != null && atElapsed + wait + buf.duration > until + 0.3) return;
      const src = ctx.createBufferSource();
      src.buffer = buf; src.connect(this.out); src.start(startAt);
      this.live.push(src);
      src.onended = () => { this.live = this.live.filter((x) => x !== src); };
      this.busyUntil = startAt + buf.duration + 0.35;
      Snd.duck(startAt, buf.duration);
    },
    stop() {
      this.live.forEach((s) => { try { s.stop(); } catch (e) {} });
      this.live = []; this.busyUntil = 0;
    },
  };

  // ------------------------------------------------------------------- state
  const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch (e) { return {}; } })();
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify({ level, mode, view, voice: Voice.who, sound: Snd.on, shot: shotKind, shotOpt: SHOT.opt })); } catch (e) {} };
  let level = Math.min(7, Math.max(1, +saved.level || 1));
  let mode = ['session', 'shot', 'reset', 'pacer'].includes(saved.mode) ? saved.mode : 'session';
  let view = saved.view === 'top' ? 'top' : 'pov';
  Voice.who = VOICES.includes(saved.voice) || saved.voice === 'off' ? saved.voice : 'isabella';
  if (saved.sound === false) Snd.on = false;
  let eyes = false;
  let tl = build(level, mode, eyes);
  let running = false, elapsed = 0, lastNow = 0, cursor = 0, pacerBreath = -1;
  let caption = '', captionAt = -99, wakeLock = null;

  // ---------------------------------------------------------------- geometry
  const R = 1.4;
  const V = (x, y) => ({ x, y });
  const sub = (a, b) => V(a.x - b.x, a.y - b.y);
  const add = (a, b) => V(a.x + b.x, a.y + b.y);
  const mul = (a, k) => V(a.x * k, a.y * k);
  const len = (a) => Math.hypot(a.x, a.y);
  const norm = (a) => mul(a, 1 / len(a));
  const dot = (a, b) => a.x * b.x + a.y * b.y;
  const rot = (a, r) => V(a.x * Math.cos(r) - a.y * Math.sin(r), a.x * Math.sin(r) + a.y * Math.cos(r));
  const lerp = (a, b, k) => a + (b - a) * k;
  const lerpV = (a, b, k) => V(lerp(a.x, b.x, k), lerp(a.y, b.y, k));
  const clamp = (k) => Math.max(0, Math.min(1, k));
  const easeOut = (k) => 1 - Math.pow(1 - clamp(k), 3);
  const easeInOut = (k) => { k = clamp(k); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };

  // ------------------------------------------------------------------ shots
  // A routine is one stroke: where the balls sit, where the tip meets the white,
  // the pace, and the white's path to a landing spot. Cushions bounce it.
  const LIM = { x0: R, x1: 100 - R, y0: R, y1: 50 - R }; // a ball's centre against each cushion
  function travel(from, dir, dist, english) {
    const pts = [from]; let p = from, d = norm(dir), left = dist, n = 0;
    while (left > 0.01 && n < 4) {
      const tx = d.x > 0 ? (LIM.x1 - p.x) / d.x : d.x < 0 ? (LIM.x0 - p.x) / d.x : Infinity;
      const ty = d.y > 0 ? (LIM.y1 - p.y) / d.y : d.y < 0 ? (LIM.y0 - p.y) / d.y : Infinity;
      const t = Math.min(tx, ty);
      if (t >= left) { p = add(p, mul(d, left)); pts.push(p); break; }
      p = add(p, mul(d, t)); pts.push(p); left -= t; n++;
      const into = tx < ty ? V(Math.sign(d.x), 0) : V(0, Math.sign(d.y)); // centre → cushion
      d = tx < ty ? V(-d.x, d.y) : V(d.x, -d.y);
      // side spin grips the cushion: right english pushes the white along (-into.y, into.x)
      if (n === 1 && english) d = norm(add(d, mul(V(-into.y, into.x), 0.45 * english)));
      left *= 0.8; // the cushion takes some pace
    }
    return pts;
  }
  const pathLen = (pts) => pts.slice(1).reduce((a, q, i) => a + len(sub(q, pts[i])), 0);
  function along(pts, d) {
    for (let i = 1; i < pts.length; i++) {
      const seg = len(sub(pts[i], pts[i - 1]));
      if (d <= seg) return lerpV(pts[i - 1], pts[i], seg ? d / seg : 1);
      d -= seg;
    }
    return pts[pts.length - 1];
  }

  const CORNER = V(100, 0);
  const STRAIGHT = norm(V(-2, 1)); // the straight-in line, out from the top-right corner
  const SHOTS = {
    cut:    { name: 'Cut' },
    stop:   { name: 'Stop', opts: { short: 'Short', medium: 'Medium', long: 'Long' }, def: 'medium' },
    follow: { name: 'Follow' },
    draw:   { name: 'Draw' },
    side:   { name: 'Side', opts: { left: 'Left', right: 'Right' }, def: 'left' },
    lag:    { name: 'Lag' },
  };
  function layout(kind, opt) {
    if (kind === 'cut' || kind === 'side') {
      const e = kind === 'side' ? (opt === 'right' ? 1 : -1) : 0;
      return {
        pocket: CORNER, ob: V(64, 18), cb: V(26, 16), travel: 48, english: e, pace: 4,
        tip: V(0.55 * e, e ? 0 : -0.05),
        tipText: e ? (e > 0 ? 'Right of centre' : 'Left of centre') : 'Centre · stun',
        goal: e ? 'Same cut · watch the spin change the rebound' : 'Off the bottom rail, out to the middle',
      };
    }
    if (kind === 'stop') {
      const d = { short: 9, medium: 26, long: 52 }[opt];
      const ob = add(CORNER, mul(STRAIGHT, 20));
      return {
        pocket: CORNER, ob, cb: add(ob, mul(STRAIGHT, 2 * R + d)), travel: 0,
        pace: { short: 2, medium: 3, long: 4 }[opt],
        tip: V(0, { short: -0.2, medium: -0.35, long: -0.5 }[opt]),
        tipText: { short: 'Just below centre', medium: 'A tip below centre', long: 'Well below centre' }[opt],
        goal: 'The white stops dead where the 1 was',
      };
    }
    if (kind === 'follow' || kind === 'draw') {
      const ob = add(CORNER, mul(STRAIGHT, 34));
      const draw = kind === 'draw';
      return {
        pocket: CORNER, ob, cb: add(ob, mul(STRAIGHT, 2 * R + 24)), travel: 16, back: draw, pace: 3,
        tip: V(0, draw ? -0.6 : 0.55), tipText: draw ? 'Low · below centre' : 'Above centre',
        goal: draw ? 'The white comes back about 40 cm' : 'The white rolls on about 40 cm',
      };
    }
    // lag: no object ball. Up to the foot rail and back, to stop near the head rail
    return { lag: true, cb: V(24, 25), pace: 3, tip: V(0, 0.15), tipText: 'Centre, a touch high', goal: 'Up and back · stop near the head rail' };
  }

  let POCKET, OB, CB, NOB, GHOST, AIM, TAN, ROLL, ROLL_CTRL, ROLL_END, PATH, TARGET, CUT, HAS_OB;
  function applyShot(kind, opt) {
    const def = SHOTS[kind] || SHOTS.cut;
    if (!SHOTS[kind]) kind = 'cut';
    opt = def.opts ? (opt in def.opts ? opt : def.def) : null;
    const s = layout(kind, opt);
    SHOT = Object.assign({ kind, opt, name: def.name }, s);
    CB = s.cb;
    if (s.lag) {
      HAS_OB = false;
      PATH = travel(CB, V(1, 0), (LIM.x1 - CB.x) + (LIM.x1 - 6) / 0.8);
      GHOST = PATH[1]; OB = GHOST; POCKET = GHOST;
      AIM = V(1, 0); NOB = AIM; TAN = V(0, 1); CUT = 0;
    } else {
      HAS_OB = true;
      POCKET = s.pocket; OB = s.ob;
      NOB = norm(sub(POCKET, OB));                  // object ball's path
      GHOST = sub(OB, mul(NOB, 2 * R));             // where the white must be at contact
      AIM = norm(sub(GHOST, CB));                   // stroke line
      const c = Math.min(1, dot(AIM, NOB));
      CUT = Math.round((Math.acos(c) * 180) / Math.PI);
      const tn = sub(AIM, mul(NOB, c));             // stun: 90° off the object ball's path
      TAN = len(tn) > 1e-3 ? norm(tn) : V(-NOB.y, NOB.x);
      if (!s.travel) PATH = [GHOST];
      else if (CUT < 3) PATH = travel(GHOST, s.back ? mul(AIM, -1) : AIM, s.travel);
      else PATH = travel(GHOST, TAN, s.travel, s.english);
    }
    TARGET = PATH[PATH.length - 1];
    const sd = Math.sign(AIM.x * TAN.y - AIM.y * TAN.x) || 1;
    ROLL = rot(AIM, (sd * Math.PI) / 6);              // roll: ~30° off the aim line
    ROLL_CTRL = add(GHOST, mul(TAN, 5));
    ROLL_END = add(GHOST, mul(ROLL, 13));
    // timing: the white's run to contact, then its run along the path
    const speed = 30 + 10 * s.pace;
    SHOT.hasOB = HAS_OB;
    SHOT.tc = HAS_OB ? 0.25 + Math.min(1.4, len(sub(GHOST, CB)) / speed) : 0.25;
    SHOT.runLen = pathLen(PATH);
    SHOT.run = SHOT.runLen ? 0.6 + SHOT.runLen / (HAS_OB ? 22 : 40) : 0;
  }
  const EXTRA = [V(62, 40), V(22, 38)];               // balls 2 and 3 for "three ahead"
  let shotKind = SHOTS[saved.shot] ? saved.shot : 'cut';
  let shotOpt = saved.shotOpt || null;
  applyShot(shotKind, shotOpt);
  const BALL = ['#f2c230', '#2f5fc4', '#c9302c'];
  const POCKETS = [V(0, 0), V(50, -0.6), V(100, 0), V(0, 50), V(50, 50.6), V(100, 50)];

  // --------------------------------------------------------------- drawing
  const canvas = $('[data-canvas]');
  const ctx = canvas.getContext('2d');
  const cv3 = $('[data-canvas3d]');
  let z3ready = false, dprNow = 1;
  let W = 0, H = 0, S = 1, OX = 0, OY = 0, tok = {};

  function readTheme() {
    // A page that has its own --ink or --accent (another site embedding this) sets --zen-ink,
    // --zen-accent… instead; those win, so the two sets of tokens never collide.
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => (cs.getPropertyValue('--zen-' + n.slice(2)) || cs.getPropertyValue(n)).trim();
    ['--accent', '--text', '--ink', '--felt-700', '--felt-900', '--felt-500'].forEach((n) => { tok[n] = v(n); });
    tok.field = v('--field') || '#10402c';
  }
  const col = (n, a) => `rgb(${tok[n]} / ${a == null ? 1 : a})`;
  new MutationObserver(() => { readTheme(); draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  readTheme();

  function resize() {
    const box = canvas.parentElement.getBoundingClientRect();
    if (box.width < 120) return; // not laid out yet (or hidden): the ResizeObserver below calls again
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    W = box.width; H = Math.max(260, Math.round(W * 0.56));
    if (playerEl && playerEl.classList.contains('is-full')) {
      const chrome = [capEl, seekEl, ctrlEl].reduce((a, el) => a + (el ? el.offsetHeight : 0), 0);
      H = Math.max(260, window.innerHeight - chrome - 48);
      // a very wide screen: keep the table from getting letterboxed into a strip
      if (W > H * 2.2) { W = Math.round(H * 2.2); }
    }
    canvas.style.width = W + 'px'; if (cv3) cv3.style.width = W + 'px';
    canvas.style.height = H + 'px';
    dprNow = dpr;
    if (cv3) cv3.style.height = H + 'px';
    if (z3ready) window.Zen3D.resize(W, H, dpr);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // a band on top for the word, one below for pace and the breath bar
    const top = Math.round(Math.min(W, H) * 0.14) + 8, bottom = 50, avail = H - top - bottom;
    S = Math.min((W - 40) / 110, avail / 58);
    OX = (W - 100 * S) / 2; OY = top + 4 * S + (avail - 58 * S) / 2;
    draw();
  }
  const P = (v) => [OX + v.x * S, OY + v.y * S];

  function breathAt(t) {
    const p = ((t % BREATH) + BREATH) % BREATH;
    const inhale = p < HALF;
    const b = inhale ? easeInOut(p / HALF) : 1 - easeInOut((p - HALF) / HALF);
    return { b, inhale, count: Math.floor(inhale ? p : p - HALF) + 1 };
  }

  function serif(px) { return `italic ${px}px "Instrument Serif", Georgia, serif`; }
  function sans(px, w) { return `${w || 600} ${px}px Inter, system-ui, sans-serif`; }

  function table() {
    // rail, then cloth, then pockets and diamonds
    const [x0, y0] = P(V(-4, -4));
    ctx.fillStyle = col('--felt-900', 1);
    roundRect(x0, y0, 108 * S, 58 * S, 3 * S); ctx.fill();
    ctx.strokeStyle = col('--accent', 0.25); ctx.lineWidth = 1; ctx.stroke();
    const [x1, y1] = P(V(0, 0));
    ctx.fillStyle = col('--felt-700', 1);
    ctx.fillRect(x1, y1, 100 * S, 50 * S);
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    POCKETS.forEach((p) => { const [x, y] = P(p); ctx.beginPath(); ctx.arc(x, y, 2.4 * S, 0, Math.PI * 2); ctx.fill(); });
    ctx.fillStyle = col('--accent', 0.45);
    for (let i = 1; i < 8; i++) { if (i === 4) continue; dotAt(V(i * 12.5, -2)); dotAt(V(i * 12.5, 52)); }
    for (let i = 1; i < 4; i++) { dotAt(V(-2, i * 12.5)); dotAt(V(102, i * 12.5)); }
  }
  function dotAt(v) { const [x, y] = P(v); ctx.beginPath(); ctx.arc(x, y, Math.max(1, 0.45 * S), 0, Math.PI * 2); ctx.fill(); }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function ball(v, color, alpha, num) {
    const [x, y] = P(v);
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    const g = ctx.createRadialGradient(x - R * S * 0.35, y - R * S * 0.35, R * S * 0.1, x, y, R * S);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, color); g.addColorStop(1, shade(color));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R * S, 0, Math.PI * 2); ctx.fill();
    if (num) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, R * S * 0.45, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111'; ctx.font = sans(Math.max(7, R * S * 0.6), 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(num, x, y + 0.5); }
    ctx.globalAlpha = 1;
  }
  function shade(hex) { if (hex[0] !== '#') return hex; const n = parseInt(hex.slice(1), 16); const f = 0.55; return `rgb(${((n >> 16) & 255) * f},${((n >> 8) & 255) * f},${(n & 255) * f})`; }
  const CUE_WHITE = '#f4f1e8';

  function line(a, b, k, color, dash, width) {
    if (k <= 0) return;
    const e = lerpV(a, b, clamp(k));
    const [x0, y0] = P(a), [x1, y1] = P(e);
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width || 1.5; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore();
  }
  function quad(a, c, b, k, color, dash) {
    if (k <= 0) return;
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.setLineDash(dash || []);
    ctx.beginPath(); const [x0, y0] = P(a); ctx.moveTo(x0, y0);
    const steps = 24;
    for (let i = 1; i <= steps * clamp(k); i++) { const [x, y] = P(qpt(a, c, b, i / steps)); ctx.lineTo(x, y); }
    ctx.stroke(); ctx.restore();
  }
  const qpt = (a, c, b, s) => V((1 - s) * (1 - s) * a.x + 2 * (1 - s) * s * c.x + s * s * b.x, (1 - s) * (1 - s) * a.y + 2 * (1 - s) * s * c.y + s * s * b.y);
  function label(v, text, color, dx, dy, align) {
    const [x, y] = P(v); ctx.fillStyle = color; ctx.font = sans(Math.max(10, S * 1.7), 700);
    ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + (dx || 0), y + (dy || 0));
  }
  function rightAngle(at, a, b, alpha) {
    const s = 2.2; const p1 = add(at, mul(a, s)), p2 = add(p1, mul(b, s)), p3 = add(at, mul(b, s));
    ctx.save(); ctx.strokeStyle = col('--accent', alpha); ctx.lineWidth = 1.2; ctx.beginPath();
    let q = P(p1); ctx.moveTo(q[0], q[1]); q = P(p2); ctx.lineTo(q[0], q[1]); q = P(p3); ctx.lineTo(q[0], q[1]); ctx.stroke(); ctx.restore();
  }

  function cue(gap, alpha) {
    if (gap == null || alpha <= 0) return;
    const back = mul(AIM, -1);
    const tip = add(add(CB, mul(back, R + gap)), mul(V(-AIM.y, AIM.x), SHOT.tip.x * R * 0.6));
    const butt = add(tip, mul(back, 70));
    const [x0, y0] = P(tip), [x1, y1] = P(butt);
    ctx.save(); ctx.globalAlpha = alpha; ctx.lineCap = 'round';
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, '#e9dcc0'); g.addColorStop(0.02, '#e9dcc0'); g.addColorStop(0.025, '#3a6fb0'); g.addColorStop(0.03, '#d8c39a');
    g.addColorStop(0.6, '#b98a4e'); g.addColorStop(1, '#3b2414');
    ctx.strokeStyle = g; ctx.lineWidth = Math.max(2, S * 0.9);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.restore();
  }

  function breathGlow(v, b) {
    const [x, y] = P(v);
    const r = R * S * (1.8 + 2.6 * b);
    const g = ctx.createRadialGradient(x, y, R * S, x, y, r);
    g.addColorStop(0, col('--accent', 0.35 * (0.4 + b))); g.addColorStop(1, col('--accent', 0));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  function breathBar(br) {
    const w = Math.max(120, Math.min(320, W * 0.6, W - 4 * tipR() - 110)), x = (W - w) / 2, y = H - 22;
    ctx.fillStyle = col('--ink', 0.1); roundRect(x, y, w, 6, 3); ctx.fill();
    ctx.fillStyle = col('--accent', 0.8); roundRect(x, y, Math.max(6, w * br.b), 6, 3); ctx.fill();
    ctx.fillStyle = col('--text', 0.7); ctx.font = sans(11, 700); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
    ctx.fillText((br.inhale ? 'IN ' : 'OUT ') + br.count, W / 2, y - 4);
  }

  function ring(br, text, sub) {
    const cx = W / 2, cy = H / 2 - 8, base = Math.min(W, H);
    const r = base * (0.14 + 0.17 * br.b);
    ctx.fillStyle = col('--accent', 0.08 + 0.1 * br.b); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = col('--accent', 0.7); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = col('--accent', 0.15); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx, cy, base * 0.31, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = col('--text', 0.95); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = serif(Math.round(base * 0.1)); ctx.fillText(text, cx, cy - (sub ? base * 0.03 : 0));
    if (sub) { ctx.fillStyle = col('--text', 0.6); ctx.font = sans(Math.round(base * 0.035), 700); ctx.fillText(sub, cx, cy + base * 0.06); }
  }

  // the shot, one routine word per breath
  function gapAt(keys, i, lt) {
    const k = keys[i];
    const si = keys.indexOf('step');
    if (i < si) return null;
    if (k === 'step') return lerp(40, 4, easeOut(lt / 3));
    if (k === 'soft') return 4 - 2.5 * Math.sin((2 * Math.PI * lt) / 2.5);
    if (k === 'pause') return lerp(4, 9, easeInOut(lt / 1.5));
    if (k === 'through') {
      const g0 = keys.includes('pause') ? 9 : 4;
      if (lt < 4.6) return lerp(g0, 9, easeInOut(lt / 4.6));
      if (lt < 5) return 9;
      return lerp(9, -5, clamp((lt - 5) / 0.3));
    }
    return -5; // stay, truth
  }

  const rest = () => ({ cb: CB, ob: OB, obA: HAS_OB ? 1 : 0 });
  function strike(u) {
    // u: seconds since the cue moved through (white leaves at 0.25, contact at SHOT.tc)
    if (!HAS_OB) {
      const k = SHOT.run ? easeOut((u - 0.25) / SHOT.run) : 1;
      return { cb: u < 0.25 ? CB : along(PATH, k * SHOT.runLen), ob: OB, obA: 0 };
    }
    const tc = SHOT.tc;
    let cb;
    if (u < 0.25) cb = CB;
    else if (u < tc) cb = lerpV(CB, GHOST, (u - 0.25) / (tc - 0.25));
    else cb = SHOT.run ? along(PATH, easeOut((u - tc) / SHOT.run) * SHOT.runLen) : GHOST;
    const sink = 0.6 + len(sub(POCKET, OB)) / 35;
    const ob = u < tc ? OB : lerpV(OB, POCKET, easeOut((u - tc) / sink));
    const obA = u < tc + sink * 0.8 ? 1 : 1 - clamp((u - tc - sink * 0.8) / 0.4);
    return { cb, ob, obA };
  }
  // where the shot is at time t of a shot scene: shared by both views
  function shotState(t, sc) {
    const keys = tl.keys;
    const i = Math.min(keys.length - 1, Math.floor((t - sc.from) / BREATH));
    const lt = t - sc.from - i * BREATH;
    const idx = (k) => keys.indexOf(k);
    const done = (k) => idx(k) >= 0 && i > idx(k);
    const at = (k) => idx(k) === i;
    const prog = (k, dur, delay) => (idx(k) < 0 ? 0 : done(k) ? 1 : at(k) ? clamp((lt - (delay || 0)) / dur) : 0);
    const ti = idx('through');
    const struck = i > ti || (i === ti && lt >= 5);
    const pos = struck ? strike((i - ti) * BREATH + lt - 5) : rest();
    // the white's path and landing spot show from the side look on
    const pathK = prog('see', 1.5, 4.5);
    const hot = !struck && i >= idx('step');
    return { keys, i, lt, idx, done, at, prog, ti, struck, pos, pathK, hot };
  }
  function pathLine(k, color, dash, plot) {
    if (k <= 0 || PATH.length < 2) return;
    const total = SHOT.runLen * clamp(k);
    const pts = [PATH[0]]; let d = 0;
    for (let i = 1; i < PATH.length; i++) {
      const seg = len(sub(PATH[i], PATH[i - 1]));
      if (d + seg >= total) { pts.push(along(PATH, total)); break; }
      pts.push(PATH[i]); d += seg;
    }
    const xy = pts.map(plot).filter(Boolean);
    if (xy.length < 2) return;
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.moveTo(xy[0][0], xy[0][1]); xy.slice(1).forEach((q) => ctx.lineTo(q[0], q[1])); ctx.stroke(); ctx.restore();
  }
  function targetMark(plot, a, scale) {
    const q = plot(TARGET); if (!q || a <= 0) return;
    const pulse = 1 + 0.12 * Math.sin(Date.now() / 260);
    const r = Math.max(9, (scale || S) * R * 2.2) * pulse;
    ctx.save();
    ctx.fillStyle = col('--accent', 0.18 * a); ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = col('--accent', 0.95 * a); ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
    // the label sits above the ring, or below it when the ring is up among the titles
    const below = q[1] - r - 16 < 8 + Math.min(W, H) * 0.1 + 44;
    const ly = below ? q[1] + r + 3 : q[1] - r - 3;
    ctx.font = sans(11, 800); ctx.textAlign = 'center'; ctx.textBaseline = below ? 'top' : 'bottom';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.strokeText('LAND HERE', q[0], ly);
    ctx.fillStyle = col('--accent', a); ctx.fillText('LAND HERE', q[0], ly);
    ctx.restore();
  }
  // where the tip meets the white: a cue-ball face in the bottom-left corner, lit while you are down on it
  function tipR() { return Math.max(28, Math.min(W, H) * 0.085); }
  function tipWidget(a, hot) {
    // bottom-left, where no routine lands; the lag lands by the head rail, so it goes right
    const r = tipR(), cx = SHOT.lag ? W - r - 22 : r + 22, cy = H - r - 46;
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(0,0,0,.5)'; roundRect(cx - r - 12, cy - r - 26, 2 * r + 24, 2 * r + 52, 14); ctx.fill();
    ctx.strokeStyle = col('--accent', hot ? 0.95 : 0.45); ctx.lineWidth = hot ? 2.5 : 1; ctx.stroke();
    ctx.fillStyle = col('--accent', 0.95); ctx.font = sans(10, 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('TIP', cx, cy - r - 13);
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#cdc6b3');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.16)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx + r, cy); ctx.moveTo(cx, cy - r); ctx.lineTo(cx, cy + r); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2); ctx.stroke();
    const pulse = hot ? 1 + 0.18 * Math.sin(Date.now() / 170) : 1;
    const tx = cx + SHOT.tip.x * r, ty = cy - SHOT.tip.y * r, tr = r * 0.19 * pulse;
    ctx.fillStyle = '#2f5fa0'; ctx.beginPath(); ctx.arc(tx, ty, tr, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = col('--accent', 1); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tx, ty, tr + 3, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = col('--text', 0.92); ctx.font = sans(10, 700); ctx.textBaseline = 'middle';
    ctx.fillText(SHOT.tipText.toUpperCase(), cx, cy + r + 13, 2 * r + 20);
    ctx.restore();
  }
  function paceDots(k, x0, y0) {
    ctx.fillStyle = col('--text', 0.75); ctx.font = sans(11, 700); ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('PACE', x0, y0);
    for (let j = 0; j < 5; j++) {
      ctx.fillStyle = j < Math.round(k * SHOT.pace) ? col('--accent', 0.95) : col('--ink', 0.18);
      ctx.beginPath(); ctx.arc(x0 + 46 + j * 16, y0, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  const plot2d = (v) => P(v);

  function drawShot(t, sc) {
    const L = tl.L;
    const st = shotState(t, sc);
    const { keys, i, lt, idx, at, prog, struck, pos } = st;
    const br = breathAt(t);
    table();

    // three ahead: ring the next three balls, in order (not on a lag: there is no 1)
    if (HAS_OB && idx('three') >= 0 && i >= idx('three')) {
      const targets = [OB, EXTRA[0], EXTRA[1]];
      targets.forEach((v, j) => {
        const k = prog('three', 0.8, j * 1.2);
        if (k <= 0) return;
        const [x, y] = P(v);
        ctx.strokeStyle = col('--accent', (struck ? 0.25 : 0.85) * k); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, R * S * 2.2, 0, Math.PI * 2 * k); ctx.stroke();
        ctx.fillStyle = col('--accent', (struck ? 0.35 : 1) * k); ctx.font = sans(Math.max(10, S * 1.8), 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(j + 1), x + R * S * 2.6, y - R * S * 2.6);
      });
    }
    // see: the object ball's line and the stroke line, then the white's path and landing spot
    const lineA = struck ? 0.25 : 0.85;
    if (HAS_OB) {
      line(OB, POCKET, prog('see', 2), col('--accent', lineA), [6, 5]);
      const gk = prog('see', 1, 2);
      if (gk > 0 && !struck) { const [gx, gy] = P(GHOST); ctx.strokeStyle = col('--ink', 0.6 * gk); ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.arc(gx, gy, R * S, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]); }
      line(CB, GHOST, prog('see', 1.5, 2), col('--ink', struck ? 0.12 : 0.35), [2, 4]);
    }
    pathLine(st.pathK, col('--text', struck ? 0.3 : 0.75), [6, 5], plot2d);
    if (L.two && CUT >= 3 && st.pathK >= 1 && !struck) { rightAngle(GHOST, NOB, TAN, 0.9); label(add(GHOST, mul(TAN, 7)), '90°', col('--accent', 0.95), 8, 0); }
    targetMark(plot2d, st.pathK * (struck ? 0.6 : 1));
    // choose: the pace
    if (idx('choose') >= 0 && i >= idx('choose') && !struck) paceDots(prog('choose', 2), W - 14 - 4 * 16 - 52, OY + 54 * S + 14);

    if (HAS_OB && idx('three') >= 0) { ball(EXTRA[0], BALL[1], 1, '2'); ball(EXTRA[1], BALL[2], 1, '3'); }
    if (pos.obA > 0) ball(pos.ob, BALL[0], pos.obA, '1');
    breathGlow(pos.cb, br.b);
    ball(pos.cb, CUE_WHITE, 1);

    const truthK = idx('truth') >= 0 ? prog('truth', 1.5) : 0;
    cue(gapAt(keys, i, lt), 1 - truthK * 0.85);
    tipWidget(1, st.hot);

    // the word of this breath
    const w = WORDS[keys[i]].word;
    const wa = lt < HALF ? 0.35 : Math.min(1, 0.35 + (lt - HALF) * 1.3);
    ctx.fillStyle = col('--text', wa); ctx.font = serif(Math.round(Math.min(W, H) * 0.085)); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(w, W / 2, 8);
    ctx.fillStyle = col('--text', 0.5); ctx.font = sans(10, 700);
    ctx.fillText(`${SHOT.name.toUpperCase()} · ${i + 1} / ${keys.length}`, W / 2, 8 + Math.min(W, H) * 0.1);
    breathBar(br);
  }

  function drawPhysics(t, sc) {
    const L = tl.L;
    const u = ((t - sc.from) % (2 * BREATH));
    const br = breathAt(t);
    table();
    const fade = u > 18 ? 1 - (u - 18) / 2 : 1;
    if (HAS_OB) {
      line(CB, GHOST, clamp(u / 1.5), col('--ink', 0.35 * fade), [2, 4]);
      line(OB, POCKET, clamp(u / 1.5), col('--accent', 0.6 * fade), [6, 5]);
    }
    const s = u - 1.75; // strike clock
    const p = s < 0 ? rest() : strike(s);
    pathLine(clamp(u / 1.5), col('--text', 0.7 * fade), [6, 5], plot2d);
    targetMark(plot2d, fade);
    if (L.two && SHOT.kind === 'cut' && s > SHOT.tc) {
      quad(GHOST, ROLL_CTRL, ROLL_END, clamp((s - SHOT.tc) / 2.4), col('--accent', 0.8 * fade), [2, 4]);
      if (s > 2.6) {
        rightAngle(GHOST, NOB, TAN, 0.9 * fade);
        label(add(GHOST, mul(TAN, 9)), 'stun · 90°', col('--text', 0.95 * fade), -2.6 * S, 0, 'right');
        label(ROLL_END, 'roll · ≈30°', col('--accent', 0.95 * fade), -0.5 * S, -2.8 * S, 'right');
        ball(ROLL_END, CUE_WHITE, 0.35 * fade);
      }
    }
    if (p.obA > 0) ball(p.ob, BALL[0], p.obA, '1');
    breathGlow(p.cb, br.b);
    ball(p.cb, CUE_WHITE, 1);
    cue(s < -0.4 ? 8 : s < 0 ? lerp(8, -4, (s + 0.4) / 0.4) : s < 3 ? -4 : null, 1);
    tipWidget(1, false);
    ctx.fillStyle = col('--text', 0.8); ctx.font = serif(Math.round(Math.min(W, H) * 0.07)); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(`${SHOT.name}: where the stroke sends it`, W / 2, 8, W - 24);
    breathBar(br);
  }

  function drawMantra(t, sc) {
    const br = breathAt(t);
    const words = tl.words, n = words.length;
    let hi = -1;
    (sc.rounds || []).forEach((rt) => { if (t >= rt && t < rt + HALF) hi = Math.floor(((t - rt) / HALF) * n); });
    const base = Math.min(W, H);
    // soft ring behind
    ctx.fillStyle = col('--accent', 0.05 + 0.07 * br.b); ctx.beginPath(); ctx.arc(W / 2, H / 2 - 8, base * (0.2 + 0.18 * br.b), 0, Math.PI * 2); ctx.fill();
    // lay the words out, wrapping
    let fs = Math.round(base * 0.085);
    ctx.font = serif(fs);
    const gap = fs * 0.55;
    const widths = words.map((w) => ctx.measureText(w).width);
    const rows = [[]]; let rw = 0;
    widths.forEach((w, j) => { if (rw + w > W - 40 && rows[rows.length - 1].length) { rows.push([]); rw = 0; } rows[rows.length - 1].push(j); rw += w + gap; });
    const lh = fs * 1.25, top = H / 2 - 8 - (rows.length * lh) / 2 + lh / 2;
    rows.forEach((row, r) => {
      const total = row.reduce((a, j) => a + widths[j], 0) + gap * (row.length - 1);
      let x = (W - total) / 2;
      row.forEach((j) => {
        ctx.fillStyle = j === hi ? col('--accent', 1) : col('--text', hi >= 0 && j < hi ? 0.75 : 0.4);
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(words[j], x, top + r * lh);
        x += widths[j] + gap;
      });
    });
    breathBar(br);
  }

  function drawPacer(t) {
    const br = breathAt(t);
    const k = Math.floor(t / BREATH) % tl.words.length;
    ring(br, br.inhale ? 'in' : tl.words[k], br.inhale ? `${br.count}` : `out ${br.count}`);
  }

  // ------------------------------------------------- shooter's eyes (3D)
  // The 3D scene is drawn by zen3d.js; the words, guide lines and labels are
  // drawn here on the transparent 2D canvas above it, in light ink.
  const LIGHT = { '--text': '242 240 232', '--ink': '255 255 255', '--accent': '236 196 128' };
  function withLight(fn) { const keep = tok; tok = Object.assign({}, tok, LIGHT); try { fn(); } finally { tok = keep; } }
  const proj = (v, h) => window.Zen3D.project(v, h == null ? 0.06 : h);
  function pline(a, b, k, color, dash, width) {
    if (k <= 0) return;
    const p0 = proj(a), p1 = proj(lerpV(a, b, clamp(k)));
    if (!p0.vis || !p1.vis) return;
    ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = width || 2; ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke(); ctx.restore();
  }
  function ptext(v, text, color, dx, dy, align, h, size) {
    const p = proj(v, h); if (!p.vis) return;
    ctx.font = sans(size || 13, 700); ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(text, p.x + (dx || 0), p.y + (dy || 0));
    ctx.fillStyle = color; ctx.fillText(text, p.x + (dx || 0), p.y + (dy || 0));
  }
  // what the eyes and feet are doing, said in a few words
  function doing(keys, i, lt) {
    const k = keys[i];
    if (k === 'three') return 'Standing · plan three balls';
    const read = !HAS_OB ? 'read the length' : CUT < 3 ? 'straight in · full ball' : `cut ≈ ${CUT}°`;
    const sight = HAS_OB ? `Behind the 1 · ghost, 1, pocket in line · ${read}` : `Down the table · ${read}`;
    if (k === 'see') return lt < 2 ? 'Standing · behind the white' : lt < 4.5 ? (HAS_OB ? 'Walking round to the 1' : 'Looking down the table') : lt < 7 ? sight : lt < 9.5 ? 'Back behind the white' : 'Behind the white';
    if (k === 'choose') return SHOT.goal;
    if (k === 'step') return lt < 4 ? 'Stepping in, going down' : 'Down on the ball';
    if (k === 'soft') return 'Practice strokes · eyes white, then object ball';
    if (k === 'pause') return 'Still at the back · eyes on the contact point';
    if (k === 'through') return lt < 5 ? 'Eyes on the contact point' : 'Impact · head still';
    if (k === 'stay') return 'Stay down';
    if (k === 'truth') return lt < 1 ? 'Stay down' : 'Standing up · what happened?';
    return '';
  }
  function povTitle(word, sub, step) {
    const base = Math.min(W, H);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 8;
    if (word) { ctx.fillStyle = col('--text', 0.95); ctx.font = serif(Math.round(base * 0.085)); ctx.fillText(word, W / 2, 8, W - 24); }
    if (step) { ctx.fillStyle = col('--text', 0.6); ctx.font = sans(10, 700); ctx.fillText(step, W / 2, 8 + base * 0.1); }
    ctx.shadowBlur = 0;
    if (sub) {
      ctx.font = sans(11, 700); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(sub.toUpperCase()).width + 20, y = 8 + base * 0.1 + 18;
      ctx.fillStyle = 'rgba(0,0,0,.5)'; roundRect(W / 2 - w / 2, y, w, 22, 11); ctx.fill();
      ctx.fillStyle = col('--accent', 0.95); ctx.fillText(sub.toUpperCase(), W / 2, y + 11);
    }
  }
  function render3d(s) {
    window.Zen3D.render(Object.assign({ keys: tl.keys, i: -1, lt: 0, cb: CB, ob: OB, obA: HAS_OB ? 1 : 0, hasOB: HAS_OB, tip: SHOT.tip, gap: null, three: HAS_OB && tl.keys.includes('three'), threeT: -1, ghostA: 0, targetA: 0 }, s));
  }
  const plot3d = (v) => { const q = proj(v); return q.vis ? [q.x, q.y] : null; };
  function idlePOV() {
    render3d({ targetA: 0.8 });
    withLight(() => {
      targetMark(plot3d, 0.9, 6);
      tipWidget(1, false);
      povTitle(tl.words.join(' · '), `${SHOT.name} · ${SHOT.goal}`);
      ctx.fillStyle = col('--text', 0.7); ctx.font = sans(12, 600); ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.fillText('Press play. Five seconds in, five seconds out.', W / 2, H - 12);
    });
  }
  function drawShotPOV(t, sc) {
    const L = tl.L;
    const st = shotState(t, sc);
    const { keys, i, lt, idx, at, prog, struck, pos } = st;
    const truthK = idx('truth') >= 0 ? prog('truth', 1.5) : 0;
    const t3 = idx('three');
    const ci = idx('choose');
    const targetA = struck ? 0.5 : st.pathK;
    render3d({
      i, lt, cb: pos.cb, ob: pos.ob, obA: pos.obA,
      gap: truthK > 0.6 ? null : gapAt(keys, i, lt),
      threeT: t3 < 0 || !HAS_OB ? -1 : i === t3 ? lt : i > t3 && !struck ? 99 : -1,
      ghostA: struck || !HAS_OB ? 0 : prog('see', 1, 2),
      targetA,
    });
    const br = breathAt(t);
    withLight(() => {
      const faint = struck ? 0.2 : 0.9;
      if (HAS_OB) {
        pline(OB, POCKET, prog('see', 1.5), col('--accent', faint), [8, 6]);
        pline(CB, GHOST, prog('see', 1.5, 1), col('--ink', struck ? 0.12 : 0.55), [3, 5]);
      }
      pathLine(st.pathK, col('--text', struck ? 0.25 : 0.85), [8, 6], plot3d);
      targetMark(plot3d, targetA, 6);
      const sideOn = at('see') ? clamp((lt - 4.5) / 0.8) * (1 - clamp((lt - 7) / 0.8)) : 0;
      if (sideOn > 0 && HAS_OB) {
        ptext(GHOST, CUT < 3 ? 'straight in · full ball' : `cut ≈ ${CUT}°`, col('--accent', sideOn), 0, 26, 'center', 0.06, 15);
        if (L.two && CUT >= 3 && !SHOT.english) ptext(add(GHOST, mul(TAN, 12)), 'white leaves at 90°', col('--text', sideOn), 10, 0);
      }
      if (HAS_OB && t3 >= 0 && !struck) [OB, EXTRA[0], EXTRA[1]].forEach((v, j) => {
        if (i === t3 && lt >= j * 2.5) ptext(v, String(j + 1), col('--accent', 1), 16, -16, 'left', R * 2, 15);
      });
      if (ci >= 0 && i >= ci && !struck) paceDots(prog('choose', 2), W - 14 - 4 * 16 - 52, 22);
      tipWidget(1, st.hot);
      const w = WORDS[keys[i]].word;
      const wa = lt < HALF ? 0.4 : Math.min(1, 0.4 + (lt - HALF) * 1.3);
      ctx.globalAlpha = wa; povTitle(w, null, null); ctx.globalAlpha = 1;
      povTitle(null, doing(keys, i, lt), `${i + 1} / ${keys.length}`);
      breathBar(br);
    });
  }

  function draw() {
    if (!W) return;
    const t = elapsed;
    const sc = mode === 'pacer' ? null : (tl.scenes.find((s) => t >= s.from && t < s.to) || tl.scenes[tl.scenes.length - 1]);
    const idleNow = !running && t === 0;
    const pov = view === 'pov' && z3ready && mode !== 'pacer' && (idleNow || (sc && sc.kind === 'shot'));
    if (cv3) cv3.style.visibility = pov ? 'visible' : 'hidden';
    ctx.clearRect(0, 0, W, H);
    if (pov) { if (idleNow) idlePOV(); else drawShotPOV(t, sc); return; }
    ctx.fillStyle = tok.field; ctx.fillRect(0, 0, W, H);
    if (mode === 'pacer') { drawPacer(t); return; }
    if (idleNow) return idle();
    if (sc.kind === 'shot') drawShot(t, sc);
    else if (sc.kind === 'physics') drawPhysics(t, sc);
    else if (sc.kind === 'mantra') drawMantra(t, sc);
    else { const br = breathAt(t); ring(br, sc.label && !br.inhale ? sc.label : (br.inhale ? 'in' : 'out'), String(br.count)); }
  }
  function idle() {
    table();
    if (HAS_OB) { ball(OB, BALL[0], 1, '1'); line(OB, POCKET, 1, col('--accent', 0.3), [6, 5]); }
    pathLine(1, col('--text', 0.35), [6, 5], plot2d);
    targetMark(plot2d, 0.8);
    ball(CB, CUE_WHITE, 1);
    tipWidget(1, false);
    ctx.fillStyle = col('--text', 0.92); ctx.font = serif(Math.round(Math.min(W, H) * 0.085)); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText(tl.words.join(' · '), W / 2, 8, W - 24);
    ctx.fillStyle = col('--text', 0.6); ctx.font = sans(12, 600); ctx.textBaseline = 'bottom';
    ctx.fillText('Press play. Five seconds in, five seconds out.', W / 2, H - 12);
  }

  // ------------------------------------------------------------------ engine
  function fire(e) {
    if (e.sfx === 'bell') Snd.bell();
    else if (e.sfx === 'click') Snd.click(0.4);
    else if (e.sfx === 'tick') Snd.click(0.12);
    if (e.say) { Voice.say(e.say, e.until, e.t); setCaption(e.say); }
  }
  function setCaption(text) { caption = text; captionAt = elapsed; capEl.textContent = text; capEl.classList.add('is-on'); }

  function tick() {
    if (!running) return;
    const now = performance.now();
    elapsed += Math.min(1, (now - lastNow) / 1000);
    lastNow = now;
    if (elapsed >= tl.dur) { elapsed = tl.dur; stop(true); return; }
    const br = breathAt(elapsed);
    Snd.breath(br.b, br.inhale);
    if (mode === 'pacer') {
      const bi = Math.floor((elapsed - HALF) / BREATH);
      if (elapsed >= HALF && bi !== pacerBreath) {
        pacerBreath = bi;
        const w = tl.words[Math.floor(elapsed / BREATH) % tl.words.length];
        Snd.click(0.15); Voice.say(w + '.'); setCaption(w);
      }
    }
    while (cursor < tl.ev.length && tl.ev[cursor].t <= elapsed) {
      const e = tl.ev[cursor++];
      if (elapsed - e.t < 1.5) fire(e);   // skip anything we have already passed
    }
    if (elapsed - captionAt > 6) capEl.classList.remove('is-on');
    ui();
  }
  function loop() { if (!running) return; tick(); draw(); requestAnimationFrame(loop); }
  // a slow second clock so sound and voice keep time when the frame loop is throttled
  setInterval(() => { if (running) tick(); }, 250);

  function start() {
    if (running) return;
    if (elapsed >= tl.dur) restart(false);
    running = true; lastNow = performance.now();
    Snd.start();
    Voice.prefetch(tl.ev.filter((e) => e.say).map((e) => e.say).concat(tl.words));
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then((l) => { wakeLock = l; }).catch(() => {});
    ui(); requestAnimationFrame(loop);
  }
  function stop(ended, keepEyes) {
    running = false;
    Snd.stop(); Voice.stop();
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
    if (ended) { capEl.textContent = mode === 'reset' ? 'Next shot.' : 'Session done. Chalk up.'; capEl.classList.add('is-on'); }
    if (eyes && !keepEyes) setEyes(false);
    ui(); draw();
  }
  function restart(go) {
    const was = running || go;
    if (running) stop(false, true);
    elapsed = 0; cursor = 0; pacerBreath = -1; capEl.classList.remove('is-on'); capEl.textContent = '';
    tl = build(level, mode, eyes);
    renderMarks();
    draw(); ui();
    if (was) start();
  }

  // ---------------------------------------------------------------------- UI
  const capEl = $('[data-caption]');
  const playBtn = $('[data-play]');
  const timeEl = $('[data-time]');
  const barEl = $('[data-progress]');
  const dark = document.querySelector('[data-zen-dark]');
  const darkTime = dark && dark.querySelector('[data-dark-time]');
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function ui() {
    playBtn.textContent = running ? 'Pause' : elapsed > 0 && elapsed < tl.dur ? 'Resume' : 'Play';
    playBtn.setAttribute('aria-pressed', running ? 'true' : 'false');
    const finite = Number.isFinite(tl.dur);
    const here = finite ? markAt(elapsed) : null;
    timeEl.textContent = finite ? `${here ? here.name + ' · ' : ''}${fmt(elapsed)} / ${fmt(tl.dur)}` : fmt(elapsed);
    barEl.style.width = finite ? `${(100 * elapsed) / tl.dur}%` : '0%';
    if (darkTime) darkTime.textContent = finite ? `${fmt(Math.max(0, tl.dur - elapsed))} left` : fmt(elapsed);
  }

  function setEyes(on) {
    eyes = on;
    if (!dark) return;
    dark.hidden = !on;
    document.documentElement.style.overflow = on ? 'hidden' : '';
  }

  function renderLevel() {
    $$('[data-level]').forEach((b) => { const on = +b.dataset.level === level; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
    const L = LEVELS[level - 1];
    $('[data-level-name]').textContent = `Level ${level} · ${L.name}`;
    const prev = level > 1 ? LEVELS[level - 2].words : [];
    $('[data-mantra]').innerHTML = L.words.map((k) => {
      const isNew = !prev.includes(k);
      const w = WORDS[k].word + (k === 'see' && L.two ? ' ×2' : '');
      return `<span class="zen-word${isNew ? ' is-new' : ''}">${w}</span>`;
    }).join('<span class="zen-dot" aria-hidden="true">·</span>');
    $('[data-level-detail]').innerHTML =
      `<p><b>Adds:</b> ${esc(L.adds)}</p><p><b>Skill:</b> ${esc(L.skill)}</p><p><b>Physics:</b> ${esc(L.physics)}</p><p><b>Drill:</b> ${esc(L.drill)}</p><p><b>Inner game:</b> ${esc(L.inner)}</p>`;
    renderScript();
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function renderScript() {
    const s = build(level, 'session', true);
    const r = build(level, 'reset', true);
    const rows = (x) => x.ev.filter((e) => e.say || e.sfx === 'bell')
      .map((e) => `<li><span class="t">${fmt(e.t)}</span><span>${e.say ? esc(e.say) : '<i>bell</i>'}</span></li>`).join('');
    $('[data-script]').innerHTML =
      `<h4>Five-minute session · level ${level}, eyes closed</h4><ol class="zen-script">${rows(s)}</ol>` +
      `<h4>One-minute reset</h4><ol class="zen-script">${rows(r)}</ol>`;
  }

  function renderModules() {
    $('[data-modules]').innerHTML = LEVELS.map((L, j) => `
      <button type="button" class="zen-mod glass-soft rounded-2xl p-4 text-left" data-level="${j + 1}">
        <div class="text-[10px] uppercase tracking-[0.16em] text-chalk/55">Level ${j + 1}</div>
        <div class="font-serif italic text-2xl leading-tight">${esc(L.name)}</div>
        <div class="text-xs text-cue mt-1 font-semibold">+ ${esc(L.adds)}</div>
        <p class="text-xs text-chalk/70 mt-2">${esc(L.physics)}</p>
      </button>`).join('');
  }

  function setLevel(n) { level = n; save(); renderLevel(); restart(false); }
  function setMode(m) {
    mode = m; save();
    $$('[data-mode]').forEach((b) => { const on = b.dataset.mode === m; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
    restart(false);
  }

  renderModules();
  root.addEventListener('click', (e) => {
    const lv = e.target.closest('[data-level]'); if (lv) { setLevel(+lv.dataset.level); if (lv.classList.contains('zen-mod')) canvas.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    const so = e.target.closest('[data-shotopt]'); if (so) { setShot(shotKind, so.dataset.shotopt); return; }
    const sh = e.target.closest('[data-shot]'); if (sh) { setShot(sh.dataset.shot, null); return; }
    const md = e.target.closest('[data-mode]'); if (md) { setMode(md.dataset.mode); return; }
    const vw = e.target.closest('[data-view]'); if (vw && !vw.disabled) { setView(vw.dataset.view); return; }
  });
  playBtn.addEventListener('click', () => (running ? stop() : start()));

  // ---------------------------------------------------------------- seeking
  // Markers: every section of the timeline, and inside a shot every word.
  const SCENE_NAMES = { shot: 'Shot', physics: 'Physics', mantra: 'Mantra' };
  function sceneName(sc) {
    if (SCENE_NAMES[sc.kind]) return SCENE_NAMES[sc.kind];
    if (sc.label) return sc.label;
    return sc.from === 0 ? 'Arrive' : 'Breathe';
  }
  let MARKS = [];
  function buildMarks() {
    MARKS = [];
    if (!Number.isFinite(tl.dur)) return;
    tl.scenes.forEach((sc) => {
      if (sc.kind === 'shot') tl.keys.forEach((k, i) => MARKS.push({ t: sc.from + i * BREATH, name: WORDS[k].word, minor: i > 0 }));
      else MARKS.push({ t: sc.from, name: sceneName(sc) });
    });
  }
  function markAt(t) { let m = null; MARKS.forEach((x) => { if (x.t <= t + 0.01) m = x; }); return m; }
  function renderMarks() {
    buildMarks();
    if (!marksEl) return;
    const finite = Number.isFinite(tl.dur);
    seekEl.hidden = !finite;
    marksEl.innerHTML = finite ? MARKS.filter((m) => m.t > 0).map((m) =>
      `<i class="${m.minor ? 'minor' : ''}" style="left:${(100 * m.t) / tl.dur}%" title="${esc(m.name)} · ${fmt(m.t)}"></i>`).join('') : '';
  }
  function seek(t) {
    if (!Number.isFinite(tl.dur)) return;
    t = Math.max(0, Math.min(tl.dur - 0.05, t));
    Voice.stop();
    elapsed = t; lastNow = performance.now();
    cursor = tl.ev.findIndex((e) => e.t >= t - 0.05); if (cursor < 0) cursor = tl.ev.length;
    capEl.classList.remove('is-on'); capEl.textContent = '';
    ui(); draw();
  }
  function jump(dir) {
    if (!MARKS.length) return;
    if (dir > 0) { const m = MARKS.find((x) => x.t > elapsed + 0.1); if (m) seek(m.t); }
    else { const back = MARKS.filter((x) => x.t < elapsed - 1.5); seek(back.length ? back[back.length - 1].t : 0); }
  }
  const seekEl = $('[data-seek]'), marksEl = $('[data-marks]');
  if (seekEl) {
    let dragging = false;
    const at = (e) => { const r = seekEl.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width) * tl.dur; };
    seekEl.addEventListener('pointerdown', (e) => { if (!Number.isFinite(tl.dur)) return; dragging = true; seekEl.setPointerCapture(e.pointerId); seek(at(e)); });
    seekEl.addEventListener('pointermove', (e) => {
      if (!Number.isFinite(tl.dur)) return;
      const t = at(e), m = markAt(t);
      seekEl.title = `${m ? m.name + ' · ' : ''}${fmt(t)}`;
      if (dragging) seek(t);
    });
    seekEl.addEventListener('pointerup', () => { dragging = false; });
    seekEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); jump(1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); jump(-1); }
    });
  }
  const prevBtn = $('[data-prev]'), nextBtn = $('[data-next]');
  if (prevBtn) prevBtn.addEventListener('click', () => jump(-1));
  if (nextBtn) nextBtn.addEventListener('click', () => jump(1));

  // ------------------------------------------------------------ full screen
  // The player (canvas, caption, seek bar, controls) takes the whole screen. Where the
  // browser has no element full screen (iPhone), a fixed overlay does the same job.
  const playerEl = $('[data-player]'), ctrlEl = $('[data-controls]'), fullBtn = $('[data-full]');
  function setFull(on) {
    if (!playerEl) return;
    playerEl.classList.toggle('is-full', on);
    document.documentElement.style.overflow = on ? 'hidden' : '';
    if (fullBtn) fullBtn.textContent = on ? 'Exit full screen' : 'Full screen';
    if (on && playerEl.requestFullscreen && !document.fullscreenElement) playerEl.requestFullscreen().catch(() => {});
    if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    requestAnimationFrame(resize);
  }
  if (fullBtn) fullBtn.addEventListener('click', () => setFull(!playerEl.classList.contains('is-full')));
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && playerEl.classList.contains('is-full')) setFull(false); });
  $('[data-restart]').addEventListener('click', () => restart(true));
  $('[data-eyes]').addEventListener('click', () => {
    if (mode === 'pacer') setMode('session');
    setEyes(true); restart(true);
  });
  if (dark) dark.addEventListener('click', () => stop());
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && playerEl && playerEl.classList.contains('is-full') && !eyes) setFull(false);
    if (e.key === 'Escape' && eyes) stop();
    if (e.key === ' ' && e.target === canvas) { e.preventDefault(); running ? stop() : start(); }
  });
  canvas.addEventListener('click', () => (running ? stop() : start()));

  const soundBox = $('[data-sound]');
  soundBox.checked = Snd.on;
  function setVoice(v) {
    Voice.who = v; Voice.stop(); save();
    $$('[data-voice]').forEach((b) => { const on = b.dataset.voice === v; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
    if (running) Voice.prefetch(tl.ev.filter((e) => e.say).map((e) => e.say).concat(tl.words));
  }
  $$('[data-voice]').forEach((b) => b.addEventListener('click', () => setVoice(b.dataset.voice)));
  setVoice(Voice.who);
  soundBox.addEventListener('change', () => { Snd.mute(soundBox.checked); if (!soundBox.checked) Snd.stop(); save(); });

  function geom3d() { return { R, CB, OB, POCKET, GHOST, AIM, NOB, TAN, TARGET, EXTRA, HAS_OB, TIP: SHOT.tip }; }
  function renderShots() {
    const box = $('[data-shots]'), opts = $('[data-shotopts]');
    if (!box) return;
    box.innerHTML = Object.entries(SHOTS).map(([k, d]) => `<button type="button" data-shot="${k}" class="${k === shotKind ? 'is-on' : ''}" aria-pressed="${k === shotKind}">${d.name}</button>`).join('');
    const o = SHOTS[shotKind].opts;
    opts.innerHTML = o ? Object.entries(o).map(([k, n]) => `<button type="button" data-shotopt="${k}" class="${k === SHOT.opt ? 'is-on' : ''}" aria-pressed="${k === SHOT.opt}">${n}</button>`).join('') : '';
    opts.hidden = !o;
    const note = $('[data-shotnote]'); if (note) note.textContent = `${SHOT.goal}. Tip: ${SHOT.tipText.toLowerCase()}.`;
  }
  function setShot(kind, opt) {
    shotKind = kind; applyShot(kind, opt); shotOpt = SHOT.opt;
    save(); renderShots();
    if (z3ready) window.Zen3D.setShot(geom3d());
    restart(false);
  }
  function setView(v) {
    view = v; save();
    $$('[data-view]').forEach((b) => { const on = b.dataset.view === v; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
    draw();
  }
  // zen3d.js is a module and loads after this script; it says when it is ready
  function try3d() {
    if (z3ready || !cv3 || !window.Zen3D || !window.Zen3D.init) return;
    z3ready = window.Zen3D.init(cv3, geom3d());
    if (!z3ready) {
      const b = $('[data-view="pov"]'); if (b) { b.disabled = true; b.title = 'This device cannot draw 3D'; }
      if (view === 'pov') setView('top');
      return;
    }
    window.Zen3D.resize(W, H, dprNow);
    draw();
  }
  window.addEventListener('zen3d-ready', try3d);

  renderShots();
  setMode(mode);
  setView(view);
  renderLevel();
  window.addEventListener('resize', resize);
  // the box can change size without the window doing so (a panel opening, fonts arriving)
  if (window.ResizeObserver) {
    let lastW = 0;
    new ResizeObserver(() => { const w = Math.round(canvas.parentElement.getBoundingClientRect().width); if (w !== lastW) { lastW = w; resize(); } }).observe(canvas.parentElement);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(resize);
  resize();
  try3d();
})();
