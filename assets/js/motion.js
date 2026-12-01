/*
 * FinTrack mascot (Indie Pup): MOTION SPEC. The single source of truth for every animation
 * and the state machine.
 *
 * Read by:
 *   - motion_preview.html: a browser twin of the rig, used to review the motion frame by frame
 *   - tool/mascot/rive_build/build.mjs: writes the same keyframes and states into Rive
 *
 * Units (60 fps):
 *   dx, dy, rot   offsets from the rest drawing (pup.js idle), in artboard units and degrees
 *   sx, sy, op    absolute percentages (100 = rest)
 * Nodes and pivots are listed in RIG. Ears and arms come in mirrored pairs; the helpers below
 * emit the right-hand value already negated, so every number in an animation is the real value.
 */
(function (root) {
  'use strict';
  const MOODS = ['idle', 'happy', 'celebrate', 'shocked', 'faint', 'irritated', 'concerned', 'thinking', 'sleepy', 'disappointed'];
  const FPS = 60;

  // ---------- rig: animated nodes with their pivots (artboard coordinates) ----------
  const RIG = {
    root: [100, 190], body: [100, 188], head: [100, 142], headLook: [100, 142],
    earL: [64, 56], earR: [136, 56], eyes: [100, 94], eyesLook: [100, 94], nose: [100, 109],
    armL: [70, 162], armR: [130, 162], tail: [130, 170], tag: [100, 146], shadow: [100, 191],
    // Effect pieces that scale, flip or turn need their own pivot, or Rive scales them about the
    // artboard origin. The build wraps each in `<name>_piv` at this point; the preview uses it too.
    fx_stamp_mark: [160, 176],
    // the payday coins' centres: must match PAYDAY_COINS in pup.js
    fx_payday_c0: [34, 22], fx_payday_c1: [64, 8], fx_payday_c2: [100, 16], fx_payday_c3: [136, 6], fx_payday_c4: [166, 22],
    fx_tag_shine0: [116, 146], fx_tag_shine1: [84, 164], fx_highfive_burst: [172, 72],
  };

  // ---------- easing (cubic-bezier control points; Rive limits y to [-1, 1]) ----------
  const EASE = {
    io: [0.42, 0, 0.58, 1], sine: [0.37, 0, 0.63, 1], out: [0.16, 1, 0.3, 1], in: [0.32, 0, 0.67, 0],
    soft: [0.25, 0.1, 0.25, 1], lin: 'linear', hold: 'hold',
  };

  // ---------- helpers ----------
  const K = (f, v, e = 'io') => [f, v, e];
  const neg = keys => keys.map(([f, v, e]) => [f, -v, e]);
  const add = (keys, c) => keys.map(([f, v, e]) => [f, v + c, e]);
  // Sine-like oscillation sampled at quarter periods. `frames` must be a multiple of period/4.
  function osc(period, amp, { center = 0, phase = 0, frames = period, ease = 'sine' } = {}) {
    const q = period / 4, pat = [0, 1, 0, -1], out = [];
    for (let i = 0; i * q <= frames + 1e-9; i++) out.push([Math.round(i * q), center + amp * pat[(i + phase) % 4], ease]);
    return out;
  }
  // Repeat a one-cycle key list (first and last value equal) with an offset across `frames`,
  // adding sampled boundary keys at 0 and `frames` so the loop is seamless.
  function cyc(keys, period, offset, frames) {
    const all = [];
    for (let c = -2; c * period < frames + period * 2; c++)
      keys.forEach(([f, v, e], i) => { if (i === keys.length - 1) return; all.push([f + c * period + offset, v, e]); });
    all.sort((a, b) => a[0] - b[0]);
    const sample = t => { for (let i = 0; i < all.length - 1; i++) if (all[i][0] <= t && t <= all[i + 1][0]) {
      const [f0, v0, e0] = all[i], [f1, v1] = all[i + 1]; const u = f1 === f0 ? 0 : (t - f0) / (f1 - f0);
      return [v0 + (v1 - v0) * u, e0]; } return [all[0][1], all[0][2]]; };
    const inside = all.filter(([f]) => f > 0 && f < frames);
    const [v0, e0] = sample(0), [vN] = sample(frames);
    return [[0, v0, e0], ...inside, [frames, vN, 'hold']];
  }
  const ears = keys => ({ 'earL.rot': keys, 'earR.rot': neg(keys) });
  const arms = (ch, keys) => ({ [`armL.${ch}`]: keys, [`armR.${ch}`]: ch === 'dy' ? keys : neg(keys) });
  const merge = (...ts) => Object.assign({}, ...ts);

  // ---------- per-mood rest pose (offsets from idle), from pup.js POSE ----------
  const POSE = {
    idle: { ear: 0, arm: [70, 162, 24], dy: 0, rot: 0 }, happy: { ear: 0, arm: [70, 162, 24], dy: 0, rot: 0 },
    celebrate: { ear: 0, arm: [30, 112, 38], dy: -7, rot: 0 }, shocked: { ear: -6, arm: [34, 138, 62], dy: 0, rot: 0 },
    faint: { ear: 40, arm: [70, 162, 24], dy: 0, rot: -13 }, irritated: { ear: 28, arm: [72, 160, 40], dy: 0, rot: 0 },
    concerned: { ear: 22, arm: [70, 162, 24], dy: 0, rot: 0 }, thinking: { ear: 0, arm: [70, 162, 24], dy: 0, rot: 0 },
    sleepy: { ear: 32, arm: [70, 162, 24], dy: 3, rot: 0 },
    disappointed: { ear: 34, arm: [72, 164, 16], dy: 2, rot: 0 },
  };
  function base(m, ch) {
    const p = POSE[m], [ax, ay, ar] = p.arm;
    switch (ch) {
      case 'earL.rot': return p.ear; case 'earR.rot': return -p.ear;
      case 'armL.dx': return ax - 70; case 'armR.dx': return -(ax - 70);
      case 'armL.dy': case 'armR.dy': return ay - 162;
      case 'armL.rot': return ar - 24; case 'armR.rot': return -(ar - 24);
      case 'root.dy': return p.dy; case 'root.rot': return p.rot;
      default: return /\.(sx|sy|op)$/.test(ch) ? 100 : 0;
    }
  }
  // Channels every Pose-layer animation keys, so overrides (gestures, poke, pet, talk, intros)
  // never leave a part stranded when they end.
  const CORE = ['root.dx', 'root.dy', 'root.rot', 'root.sx', 'root.sy', 'head.dx', 'head.dy', 'head.rot',
    'earL.rot', 'earR.rot', 'armL.dx', 'armL.dy', 'armL.rot', 'armR.dx', 'armR.dy', 'armR.rot', 'tag.rot',
    'eyes.dx', 'eyes.dy', 'nose.sx', 'nose.sy', 'paw_chin.dy', 'mouth_shocked.sx', 'mouth_shocked.sy', 'shadow.sx', 'shadow.op'];

  // Pose-layer animation for mood m. Offsets in `tracks` for CORE channels are relative to the
  // mood's rest pose; everything else is absolute. Missing CORE channels hold the rest pose.
  // The ground shadow is derived from root.dy (smaller and lighter while airborne).
  function pose(name, m, frames, loop, tracks = {}) {
    const t = {};
    for (const [ch, keys] of Object.entries(tracks)) t[ch] = CORE.includes(ch) && !/\.(sx|sy|op)$/.test(ch) ? add(keys, base(m, ch)) : keys;
    if (tracks['root.dy'] && !tracks['shadow.sx']) {
      // from the absolute height (offset + mood rest), so a raised rest pose doesn't grow the shadow
      const b = base(m, 'root.dy');
      t['shadow.sx'] = tracks['root.dy'].map(([f, v, e]) => [f, Math.min(100, Math.max(55, 100 + (v + b) * 1.6)), e]);
      t['shadow.op'] = tracks['root.dy'].map(([f, v, e]) => [f, Math.min(100, Math.max(35, 100 + (v + b) * 2.6)), e]);
    }
    for (const ch of CORE) if (!t[ch]) t[ch] = [[0, base(m, ch), 'hold']];
    return { name, frames, loop, tracks: t, mood: m };
  }
  // Absolute override animation (gesture / poke / pet / talk): only what it touches.
  const over = (name, frames, loop, tracks) => ({ name, frames, loop, tracks });

  // ---------- face swaps (instant) ----------
  const BROWS = ['shocked', 'irritated', 'concerned', 'thinking', 'disappointed'];
  const FX = MOODS.filter(m => m !== 'idle');
  const faceVariants = { eyes: MOODS, mouth: MOODS, brows: BROWS };
  function faceSet(eye, mouthM, browM) {
    const t = {};
    for (const v of MOODS) t[`eyes_${v}.op`] = [[0, v === eye ? 100 : 0, 'hold']];
    for (const v of MOODS) t[`mouth_${v}.op`] = [[0, v === mouthM ? 100 : 0, 'hold']];
    for (const v of BROWS) t[`brows_${v}.op`] = [[0, v === browM ? 100 : 0, 'hold']];
    return t;
  }
  function face(m) {
    const t = faceSet(m, m, BROWS.includes(m) ? m : null);
    for (const v of FX) t[`fx_${v}.op`] = [[0, v === m ? 100 : 0, 'hold']];
    t['fx_pet.op'] = [[0, 0, 'hold']];
    t['paw_chin.op'] = [[0, m === 'thinking' ? 100 : 0, 'hold']];
    t['wag_lines.op'] = [[0, m === 'happy' || m === 'celebrate' ? 100 : 0, 'hold']];
    t['blush.op'] = [[0, ['shocked', 'faint', 'sleepy', 'disappointed'].includes(m) ? 0 : 100, 'hold']];
    return over(`face_${m}`, 6, false, t);
  }

  // ---------- reusable motion pieces ----------
  const ARM_IDLE = m => { const [ax, ay, ar] = POSE[m].arm; return [70 - ax, 162 - ay, 24 - ar]; }; // offset that puts arms back at idle
  // A hop: anticipation squash, stretch on take-off, apex, landing squash, settle. Starts at frame s.
  function hop(s, h = 16, squash = 10) {
    return {
      'root.dy': [K(s, 0), K(s + 10, 0, 'out'), K(s + 14, -h * 0.4, 'out'), K(s + 26, -h, 'in'), K(s + 38, 0, 'out'), K(s + 56, 0)],
      'root.sy': [K(s, 100), K(s + 10, 100 - squash, 'out'), K(s + 14, 100 + squash * 0.8, 'out'), K(s + 26, 102), K(s + 38, 100 - squash, 'out'), K(s + 46, 103), K(s + 56, 100)],
      'root.sx': [K(s, 100), K(s + 10, 100 + squash * 0.6, 'out'), K(s + 14, 100 - squash * 0.5, 'out'), K(s + 26, 99), K(s + 38, 100 + squash * 0.7, 'out'), K(s + 46, 98), K(s + 56, 100)],
    };
  }
  // One key per frame (the later wins), in order: lets a track start at a variable frame that may be 0.
  const seq = keys => [...new Map(keys.map(k => [k[0], k])).values()].sort((a, b) => a[0] - b[0]);
  const extend = (tracks, more) => { for (const [k, v] of Object.entries(more)) tracks[k] = tracks[k] ? [...tracks[k], ...v].sort((a, b) => a[0] - b[0]) : v; return tracks; };
  const pad = (keys, frames) => { const k = [...keys]; if (k[0][0] > 0) k.unshift([0, k[0][1], 'hold']); if (k[k.length - 1][0] < frames) k.push([frames, k[k.length - 1][1], 'hold']); return k; };

  // ======================= POSE LAYER =======================
  const A = [];

  // ---- idle: three alternating behaviours ----
  A.push(pose('idle_a', 'idle', 240, true, merge({
    'root.rot': osc(240, 0.8), 'head.rot': osc(240, 2.2, { phase: 1 }), 'head.dy': osc(120, 0.6, { frames: 240 }),
    'tag.rot': osc(120, 3, { phase: 1, frames: 240 }),
    'earR.rot': [K(0, 0), K(148, 0), K(152, 10, 'out'), K(158, -4), K(166, 0), K(240, 0)],
    'earL.rot': [K(0, 0), K(60, 0), K(64, -7, 'out'), K(70, 3), K(78, 0), K(240, 0)],
  }, arms('dy', osc(120, 0.8, { frames: 240 })))));

  A.push(pose('idle_b', 'idle', 300, true, merge({
    'head.rot': [K(0, 0), K(20, -7.6, 'out'), K(28, -7), K(110, -7), K(132, 7.6, 'out'), K(140, 7), K(200, 7), K(224, 0), K(300, 0)],
    'eyes.dx': [K(0, 0), K(14, -3.5, 'out'), K(110, -3.5), K(126, 3.5, 'out'), K(200, 3.5), K(216, 0), K(300, 0)],
    'root.rot': [K(0, 0), K(24, -1), K(110, -1), K(136, 1), K(200, 1), K(226, 0), K(300, 0)],
    'tag.rot': [K(0, 0), K(26, 5), K(42, -3), K(58, 0), K(136, -5), K(152, 3), K(168, 0), K(226, 3), K(242, -1), K(256, 0), K(300, 0)],
  }, ears([K(0, 0), K(20, -6, 'out'), K(200, -6), K(226, 0), K(300, 0)]))));

  {
    const t = merge({
      'head.dy': [K(0, 0), K(20, 3, 'out'), K(28, 2.4), K(36, 3), K(44, 2.4), K(52, 3), K(60, 2.4), K(66, 3), K(84, 0, 'out'), K(240, 0)],
      'head.rot': [K(0, 0), K(20, 3), K(66, 3), K(84, 0), K(240, 0)],
      'nose.sx': [K(0, 100), K(24, 100), K(27, 113, 'out'), K(31, 100), K(35, 113, 'out'), K(39, 100), K(50, 100), K(53, 113, 'out'), K(57, 100), K(61, 113, 'out'), K(65, 100), K(240, 100)],
      'nose.sy': [K(0, 100), K(24, 100), K(27, 92, 'out'), K(31, 100), K(35, 92, 'out'), K(39, 100), K(50, 100), K(53, 92, 'out'), K(57, 100), K(61, 92, 'out'), K(65, 100), K(240, 100)],
      'tag.rot': [K(0, 0), K(108, 0), K(112, -6), K(124, 6), K(138, 14, 'out'), K(148, -8), K(158, 4), K(170, 0), K(240, 0)],
      'root.rot': [K(0, 0), K(160, 0), ...osc(80, 0.7, { frames: 80 }).map(([f, v, e]) => [f + 160, v, e])].filter((k, i, a) => !a.slice(0, i).some(o => o[0] === k[0])),
    }, ears([K(0, 0), K(76, 0), K(84, -7, 'out'), K(100, -5), K(110, 8, 'out'), K(124, -10, 'out'), K(138, 10, 'out'), K(150, -3), K(162, 0), K(240, 0)]),
      arms('dy', [K(0, 0), K(110, 2), K(124, -6, 'out'), K(138, 2, 'out'), K(150, 0), K(240, 0)]));
    extend(t, Object.fromEntries(Object.entries(hop(100, 16, 10)).map(([k, v]) => [k, pad(v, 240)])));
    A.push(pose('idle_c', 'idle', 240, true, t));
  }

  // ---- happy: double bounce with head waggle and follow-through ----
  {
    const bounce = s => ({
      'root.dy': [K(s, 0, 'out'), K(s + 7, -2, 'out'), K(s + 18, -10, 'in'), K(s + 30, 0, 'out')],
      'root.sy': [K(s, 94, 'out'), K(s + 7, 104, 'out'), K(s + 18, 101, 'in'), K(s + 30, 97, 'in')],
      'root.sx': [K(s, 105, 'out'), K(s + 7, 97, 'out'), K(s + 18, 99, 'in'), K(s + 30, 102, 'in')],
    });
    const t = {};
    extend(t, bounce(0)); extend(t, bounce(40));
    t['root.dy'].push(K(80, 0)); t['root.sy'].push(K(80, 94)); t['root.sx'].push(K(80, 105));
    Object.assign(t, {
      'head.rot': osc(80, 4), 'tag.rot': [K(0, 6), K(4, 11), K(24, -8), K(44, 11), K(64, -8), K(80, 6)],
      'fx_happy_heart.dy': [K(0, 0, 'out'), K(80, -18, 'hold')], 'fx_happy_heart.op': [K(0, 0), K(12, 100), K(52, 100), K(80, 0, 'hold')],
      'fx_happy_heart.sx': [K(0, 60, 'out'), K(20, 110), K(80, 100, 'hold')], 'fx_happy_heart.sy': [K(0, 60, 'out'), K(20, 110), K(80, 100, 'hold')],
      'fx_happy_s0.sx': osc(40, 35, { center: 85, frames: 80 }), 'fx_happy_s0.sy': osc(40, 35, { center: 85, frames: 80 }),
      'fx_happy_s1.sx': osc(40, 35, { center: 85, phase: 2, frames: 80 }), 'fx_happy_s1.sy': osc(40, 35, { center: 85, phase: 2, frames: 80 }),
      'fx_happy_s0.rot': [K(0, 0, 'lin'), K(80, 90, 'lin')], 'fx_happy_s1.rot': [K(0, 0, 'lin'), K(80, -90, 'lin')],
    }, ears([K(0, 6, 'out'), K(18, -6), K(40, 6, 'out'), K(58, -6), K(80, 6)]), arms('dy', [K(0, 1), K(18, -3), K(40, 1), K(58, -3), K(80, 1)]),
       arms('rot', [K(0, 0), K(18, 6), K(40, 0), K(58, -6), K(80, 0)]));
    A.push(pose('happy_act', 'happy', 80, true, t));
  }

  // ---- celebrate: crouch, launch into a looping double jump with waving arms and falling confetti ----
  {
    const [aix, aiy, air] = ARM_IDLE('celebrate');
    A.push(pose('celebrate_in', 'celebrate', 16, false, merge({
      'root.dy': [K(0, 7), K(10, 7, 'out'), K(16, -6)], 'root.sy': [K(0, 100), K(10, 88, 'out'), K(16, 107)], 'root.sx': [K(0, 100), K(10, 108, 'out'), K(16, 95)],
      'tag.rot': [K(0, 0), K(10, -6), K(16, 10)],
      // confetti waits for the jump (the act loop fades it in)
      ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(i => [`fx_celebrate_c${i}.op`, [K(0, 0, 'hold'), K(16, 0, 'hold')]])),
    }, arms('dx', [K(0, aix), K(10, aix), K(16, 0, 'out')]), arms('dy', [K(0, aiy), K(10, aiy + 4), K(16, -4, 'out')]),
       arms('rot', [K(0, air), K(10, air), K(16, 0, 'out')]), ears([K(0, 0), K(10, 8), K(16, -6)]))));
    const jump = (s, tilt) => ({
      'root.dy': [K(s, -6, 'out'), K(s + 14, -22, 'in'), K(s + 28, -2, 'lin'), K(s + 32, 0, 'out'), K(s + 48, 0, 'in'), K(s + 58, 0, 'out')],
      'root.sy': [K(s, 107, 'out'), K(s + 14, 102, 'in'), K(s + 28, 101, 'lin'), K(s + 32, 88, 'out'), K(s + 40, 103), K(s + 48, 92, 'in'), K(s + 58, 89, 'out')],
      'root.sx': [K(s, 95, 'out'), K(s + 14, 99, 'in'), K(s + 28, 99, 'lin'), K(s + 32, 109, 'out'), K(s + 40, 98), K(s + 48, 106, 'in'), K(s + 58, 108, 'out')],
      'root.rot': [K(s, 0), K(s + 14, tilt), K(s + 32, 0), K(s + 58, 0)],
    });
    const t = {}; extend(t, jump(0, 5)); extend(t, jump(64, -5));
    t['root.dy'].push(K(128, -6)); t['root.sy'].push(K(128, 107)); t['root.sx'].push(K(128, 95)); t['root.rot'].push(K(128, 0));
    Object.assign(t, {
      'head.rot': osc(64, 5, { frames: 128 }),
      'tag.rot': [K(0, 10), K(14, -4), K(34, 16, 'out'), K(44, -8), K(56, 4), K(64, 10), K(78, -4), K(98, 16, 'out'), K(108, -8), K(120, 4), K(128, 10)],
    }, arms('rot', osc(16, 18, { frames: 128 })), ears([K(0, -4), K(14, -10), K(32, 12, 'out'), K(42, 0), K(64, -4), K(78, -10), K(96, 12, 'out'), K(106, 0), K(128, -4)]));
    // confetti: seven pieces fall and spin, staggered, with a paper-flip flutter
    for (let i = 0; i < 7; i++) {
      const d = [0, 18, 36, 54, 9, 27, 45][i], spin = (i % 2 ? -1 : 1) * 540;
      const one = [K(0, -14, 'lin'), K(72, 52, 'hold'), K(128, -14, 'hold')];
      t[`fx_celebrate_c${i}.dy`] = cyc(one, 128, d, 128);
      t[`fx_celebrate_c${i}.op`] = cyc([K(0, 0), K(8, 100), K(58, 100), K(72, 0, 'hold'), K(128, 0, 'hold')], 128, d, 128);
      t[`fx_celebrate_c${i}.rot`] = cyc([K(0, 0, 'lin'), K(72, spin, 'hold'), K(128, 0, 'hold')], 128, d, 128);
      t[`fx_celebrate_c${i}.sx`] = osc(32, 70, { center: 30 + 0, phase: i % 4, frames: 128 }).map(([f, v, e]) => [f, Math.abs(v), e]);
    }
    for (const [s, ph] of [['s0', 0], ['s1', 2]]) {
      t[`fx_celebrate_${s}.sx`] = osc(32, 40, { center: 80, phase: ph, frames: 128 }); t[`fx_celebrate_${s}.sy`] = osc(32, 40, { center: 80, phase: ph, frames: 128 });
      t[`fx_celebrate_${s}.rot`] = [K(0, 0, 'lin'), K(128, ph ? -180 : 180, 'lin')];
    }
    A.push(pose('celebrate_act', 'celebrate', 128, true, t));
  }

  // ---- shocked: jump-back "take", then a tremble with a sliding sweat drop ----
  {
    const [aix, aiy, air] = ARM_IDLE('shocked');
    A.push(pose('shocked_in', 'shocked', 28, false, merge({
      'root.dy': [K(0, 0), K(4, -12, 'out'), K(12, -14, 'in'), K(18, 0, 'out'), K(28, 0)],
      'root.sy': [K(0, 100), K(4, 114, 'out'), K(12, 104), K(18, 90, 'out'), K(24, 103), K(28, 100)],
      'root.sx': [K(0, 100), K(4, 90, 'out'), K(12, 98), K(18, 108, 'out'), K(24, 98), K(28, 100)],
      'root.rot': [K(0, 0), K(4, -5, 'out'), K(18, 1), K(28, 0)],
      'head.dy': [K(0, 0), K(4, -4, 'out'), K(16, 1), K(28, 0)],
      'tag.rot': [K(0, 0), K(6, -14), K(18, 10), K(28, 0)],
      'fx_shocked_bang.sx': [K(0, 0, 'out'), K(6, 135), K(12, 100)], 'fx_shocked_bang.sy': [K(0, 0, 'out'), K(6, 135), K(12, 100)],
      'fx_shocked_sweat.op': [K(0, 0), K(10, 100)], 'fx_shocked_sweat.dy': [K(0, -6), K(14, 0)],
    }, arms('dx', [K(0, aix), K(4, -6, 'out'), K(16, 0)]), arms('dy', [K(0, aiy), K(4, -4, 'out'), K(16, 0)]),
       arms('rot', [K(0, air), K(4, 12, 'out'), K(16, 0)]), ears([K(0, 6), K(4, -10, 'out'), K(16, 0)]))));
    const tremble = []; for (let f = 0; f <= 48; f += 2) tremble.push([f, f % 4 ? 0.9 : -0.9, 'lin']);
    const trem2 = []; for (let f = 0; f <= 48; f += 3) trem2.push([f, (f / 3) % 2 ? 0.9 : -0.9, 'lin']);
    A.push(pose('shocked_act', 'shocked', 48, true, merge({
      'root.dx': tremble, 'head.rot': trem2,
      'fx_shocked_bang.sx': [K(0, 100), K(24, 112), K(48, 100)], 'fx_shocked_bang.sy': [K(0, 100), K(24, 112), K(48, 100)],
      'fx_shocked_sweat.dy': [K(0, 0, 'in'), K(40, 12, 'hold'), K(41, 0, 'hold'), K(48, 0)],
      'fx_shocked_sweat.op': [K(0, 100), K(28, 100, 'in'), K(40, 0, 'hold'), K(41, 0), K(48, 100)],
    }, ears(trem2.map(([f, v, e]) => [f, v * 1.5, e])))));
  }

  // ---- faint: wobble, back of the paw to the forehead, theatrical flop; then a dazed sway with orbiting stars ----
  {
    // back of the RIGHT paw to the forehead: it lands on the cream side, so it reads
    // (the left side is the tan patch, which camouflages a tan paw)
    const FORE = { dx: 2, dy: -92, rot: -40 };
    const stars = (frames, tracks) => {
      const R = [[58, 24], [100, 14], [142, 24]];
      R.forEach(([rx, ry], i) => {
        const pts = [0, 1, 2, 3].map(q => { const a = (q + i) * Math.PI / 2; return [100 + 44 * Math.cos(a) - rx, 22 + 9 * Math.sin(a) - ry, 100 + 22 * Math.sin(a)]; });
        const ks = (j) => [...[0, 1, 2, 3, 4].map(q => K(q * frames / 4, pts[q % 4][j], 'sine'))];
        tracks[`fx_faint_star${i}.dx`] = ks(0); tracks[`fx_faint_star${i}.dy`] = ks(1);
        tracks[`fx_faint_star${i}.sx`] = ks(2); tracks[`fx_faint_star${i}.sy`] = ks(2);
      });
      return tracks;
    };
    A.push(pose('faint_in', 'faint', 72, false, stars(72, merge({
      'root.rot': [K(0, 13), K(8, 16), K(16, 11), K(22, 14.5), K(30, 13, 'in'), K(46, -3, 'out'), K(54, 1.5), K(62, -0.5), K(72, 0)],
      'root.dy': [K(0, 0), K(30, -2, 'in'), K(46, 2, 'out'), K(56, 0), K(72, 0)],
      'root.sy': [K(0, 100), K(30, 103, 'in'), K(46, 92, 'out'), K(56, 102), K(72, 100)],
      'tag.rot': [K(0, 0), K(46, -16, 'out'), K(58, 8), K(72, 0)],
      'spiral_L.rot': [K(0, 0, 'lin'), K(72, 432, 'lin')], 'spiral_R.rot': [K(0, 0, 'lin'), K(72, 432, 'lin')],
      'fx_faint_ring.op': [K(0, 0), K(40, 0), K(56, 100)], 'fx_faint_star0.op': [K(0, 0), K(44, 0), K(58, 100)],
      'fx_faint_star1.op': [K(0, 0), K(48, 0), K(62, 100)], 'fx_faint_star2.op': [K(0, 0), K(52, 0), K(66, 100)],
      'armR.dx': [K(0, 0), K(10, 0), K(26, FORE.dx, 'out'), K(72, FORE.dx)], 'armR.dy': [K(0, 0), K(10, 0), K(26, FORE.dy, 'out'), K(72, FORE.dy)],
      'armR.rot': [K(0, 0), K(10, 0), K(26, FORE.rot, 'out'), K(72, FORE.rot)],
    }, ears([K(0, -40), K(30, -40, 'in'), K(46, 6, 'out'), K(58, 0), K(72, 0)])))));
    A.push(pose('faint_act', 'faint', 120, true, stars(120, {
      'root.rot': osc(120, 1.4), 'root.sy': osc(120, 1.5, { center: 100, phase: 1 }), 'tag.rot': osc(120, 3, { phase: 1 }),
      'spiral_L.rot': [K(0, 0, 'lin'), K(120, 720, 'lin')], 'spiral_R.rot': [K(0, 0, 'lin'), K(120, 720, 'lin')],
      'fx_faint_ring.op': [K(0, 100, 'hold')], 'fx_faint_star0.op': [K(0, 100, 'hold')], 'fx_faint_star1.op': [K(0, 100, 'hold')], 'fx_faint_star2.op': [K(0, 100, 'hold')],
      'armR.dx': [K(0, FORE.dx, 'hold')], 'armR.dy': add(osc(120, 1.2, { phase: 1 }), FORE.dy), 'armR.rot': add(osc(120, 3), FORE.rot),
    })));
  }

  // ---- irritated: huffing stomp, steam puffs, pulsing anger mark ----
  {
    const t = {
      'root.sy': [K(0, 100), K(4, 95, 'out'), K(10, 101), K(16, 100), K(36, 100)],
      'root.dx': [K(0, 0), K(18, 0, 'lin'), K(20, 1.2, 'lin'), K(22, -1.2, 'lin'), K(24, 1.2, 'lin'), K(26, -0.6, 'lin'), K(28, 0), K(36, 0)],
      'head.rot': [K(0, -3), K(4, -4.5, 'out'), K(18, -1.5), K(36, -3)], 'head.dy': [K(0, 0), K(4, 1.5, 'out'), K(14, 0), K(36, 0)],
      'tag.rot': [K(0, 0), K(5, 8), K(12, -5), K(20, 2), K(36, 0)],
      'fx_irritated_anger.sx': osc(18, 16, { center: 108, frames: 36 }), 'fx_irritated_anger.sy': osc(18, 16, { center: 108, frames: 36 }),
      ...ears([K(0, 0), K(4, 5, 'out'), K(14, 0), K(36, 0)]),
    };
    for (let i = 0; i < 4; i++) {
      const o = [0, 18, 9, 27][i];
      // sawtooth cycles end on a key equal to the first, one frame after the peak
      t[`fx_irritated_puff${i}.sx`] = cyc([K(0, 55, 'out'), K(35, 125, 'hold'), K(36, 55)], 36, o, 36);
      t[`fx_irritated_puff${i}.sy`] = t[`fx_irritated_puff${i}.sx`];
      t[`fx_irritated_puff${i}.op`] = cyc([K(0, 0), K(8, 100), K(24, 100), K(36, 0, 'hold')], 36, o, 36);
      t[`fx_irritated_puff${i}.dy`] = cyc([K(0, 2, 'out'), K(35, -8, 'hold'), K(36, 2)], 36, o, 36);
    }
    A.push(pose('irritated_act', 'irritated', 36, true, t));
  }

  // ---- concerned: nervous sway, wringing paws, drooping ears, dripping sweat ----
  A.push(pose('concerned_act', 'concerned', 96, true, merge({
    'root.dx': osc(96, 0.8), 'head.rot': osc(48, 1.4, { frames: 96 }), 'head.dy': osc(96, 0.6, { phase: 1 }),
    'armL.rot': osc(24, 7, { frames: 96 }), 'armR.rot': osc(24, 7, { frames: 96 }),
    'armL.dy': osc(24, 1.2, { phase: 1, frames: 96 }), 'armR.dy': osc(24, 1.2, { phase: 3, frames: 96 }),
    'tag.rot': osc(48, 2, { phase: 1, frames: 96 }),
    'fx_concerned_sweat.dy': [K(0, 0, 'in'), K(70, 13, 'hold'), K(71, 0, 'hold'), K(96, 0)],
    'fx_concerned_sweat.op': [K(0, 100), K(50, 100, 'in'), K(70, 0, 'hold'), K(86, 0), K(96, 100)],
  }, ears(osc(96, 3, { center: 1 })))));

  // ---- thinking: head tilt, paw tapping the chin, bobbing thought bubble ----
  A.push(pose('thinking_act', 'thinking', 150, true, {
    'head.rot': osc(150, 1.5, { center: 6, frames: 150 }).map(([f, v, e], i) => [Math.round(f), v, e]),
    'eyes.dx': [K(0, 1.5, 'hold')], 'eyes.dy': [K(0, -1, 'hold')],
    'paw_chin.dy': [K(0, 0), K(4, -3, 'out'), K(8, 0), K(12, -3, 'out'), K(16, 0), K(75, 0), K(79, -3, 'out'), K(83, 0), K(87, -3, 'out'), K(91, 0), K(150, 0)],
    'earR.rot': [K(0, 6, 'hold')], 'tag.rot': osc(150, 2),
    'fx_thinking_bubble.dy': [K(0, 0, 'sine'), K(75, -3, 'sine'), K(150, 0)],
    'fx_thinking_dot0.sx': osc(50, 18, { center: 100, frames: 150 }), 'fx_thinking_dot0.sy': osc(50, 18, { center: 100, frames: 150 }),
    'fx_thinking_dot1.sx': osc(50, 18, { center: 100, phase: 1, frames: 150 }), 'fx_thinking_dot1.sy': osc(50, 18, { center: 100, phase: 1, frames: 150 }),
  }));

  // ---- sleepy: a big yawn and stretch, then nodding off with drifting Zzz ----
  {
    const mo = [K(0, 0, 'hold'), K(6, 100, 'hold'), K(46, 0, 'hold'), K(72, 0, 'hold')];
    A.push(pose('sleepy_in', 'sleepy', 72, false, merge({
      'root.sy': [K(0, 100), K(20, 106, 'out'), K(40, 104), K(56, 99), K(72, 100)], 'root.sx': [K(0, 100), K(20, 97, 'out'), K(56, 101), K(72, 100)],
      'head.rot': [K(0, 0), K(20, -6, 'out'), K(48, -6), K(64, 3), K(72, 3)],
      'mouth_shocked.sy': [K(0, 100), K(6, 100, 'out'), K(20, 165), K(40, 150), K(46, 100), K(72, 100)],
      'mouth_shocked.sx': [K(0, 100), K(20, 125), K(46, 100), K(72, 100)],
      'mouth_shocked.op': mo, 'mouth_sleepy.op': mo.map(([f, v, e]) => [f, 100 - v, e]),
    }, arms('dy', [K(0, 0), K(18, -10, 'out'), K(46, -8), K(60, 0), K(72, 0)]), arms('rot', [K(0, 0), K(18, -12, 'out'), K(46, -10), K(60, 0), K(72, 0)]))));
    const t = merge({
      'root.sy': osc(180, 2.4, { center: 101 }),
      'head.rot': [K(0, 3, 'in'), K(118, 10, 'out'), K(128, 1, 'out'), K(180, 3)], 'head.dy': [K(0, 1, 'in'), K(118, 3, 'out'), K(128, 0), K(180, 1)],
      'tag.rot': [K(0, 0), K(118, 4), K(128, -6, 'out'), K(140, 3), K(156, 0), K(180, 0)],
    }, ears([K(0, 0, 'in'), K(118, 6, 'out'), K(128, -4), K(150, 0), K(180, 0)]));
    for (let i = 0; i < 3; i++) {
      const o = i * 30;
      t[`fx_sleepy_z${i}.dy`] = cyc([K(0, 4, 'out'), K(89, -16, 'hold'), K(90, 4)], 90, o, 180);
      t[`fx_sleepy_z${i}.dx`] = cyc([K(0, -4, 'sine'), K(45, 4, 'sine'), K(90, -4, 'hold')], 90, o, 180);
      t[`fx_sleepy_z${i}.op`] = cyc([K(0, 0), K(16, 100), K(60, 100), K(90, 0, 'hold')], 90, o, 180);
      t[`fx_sleepy_z${i}.sx`] = cyc([K(0, 70, 'out'), K(89, 115, 'hold'), K(90, 70)], 90, o, 180); t[`fx_sleepy_z${i}.sy`] = t[`fx_sleepy_z${i}.sx`];
    }
    A.push(pose('sleepy_act', 'sleepy', 180, true, t));
  }

  // ---- disappointed (owner decision 2026-11-12): a long sigh under a personal rain cloud ----
  {
    const t = merge({
      'root.sy': [K(0, 100), K(30, 103, 'sine'), K(70, 96, 'sine'), K(110, 100), K(150, 100)],
      'root.sx': [K(0, 100), K(30, 98, 'sine'), K(70, 102, 'sine'), K(110, 100), K(150, 100)],
      'head.dy': [K(0, 0), K(30, -1.5, 'sine'), K(72, 3, 'sine'), K(120, 2), K(150, 0)],
      'head.rot': [K(0, 0), K(72, -3, 'sine'), K(150, 0)],
      'tag.rot': osc(150, 1.5),
      'fx_disappointed_cloud.dy': osc(75, 1.6, { frames: 150 }), 'fx_disappointed_cloud.dx': osc(150, 2.5),
    }, ears([K(0, 0), K(72, 4, 'sine'), K(150, 0)]));
    for (let i = 0; i < 3; i++) {
      const o = [0, 20, 40][i];
      t[`fx_disappointed_drop${i}.dy`] = cyc([K(0, 0, 'in'), K(42, 18, 'hold'), K(60, 0, 'hold')], 60, o, 150 - 30);
      t[`fx_disappointed_drop${i}.op`] = cyc([K(0, 0), K(6, 100), K(32, 100), K(42, 0, 'hold'), K(60, 0, 'hold')], 60, o, 150 - 30);
    }
    // pad the 120-frame drop cycles to the 150-frame loop with a dry pause
    for (const k of Object.keys(t)) if (/drop/.test(k)) t[k] = [...t[k].slice(0, -1), [120, t[k][t[k].length - 1][1], 'hold'], [150, 0, 'hold']];
    A.push(pose('disappointed_act', 'disappointed', 150, true, t));
  }

  // ---- static poses (reduced motion) ----
  for (const m of MOODS) A.push(pose(`pose_${m}`, m, 6, false, m === 'faint' ? { 'armR.dx': [K(0, 2, 'hold')], 'armR.dy': [K(0, -92, 'hold')], 'armR.rot': [K(0, -40, 'hold')] } : {}));

  // ======================= OTHER LAYERS =======================
  for (const m of MOODS) A.push(face(m));
  const tailLoop = (name, keys, frames, loop = true) => A.push(over(name, frames, loop, { 'tail.rot': keys }));
  tailLoop('tail_slow', [K(0, 0), K(18, -10), K(54, 10), K(72, 0)], 72);
  tailLoop('tail_fast', [K(0, -14, 'sine'), K(7, 14, 'sine'), K(14, -14)], 14);
  tailLoop('tail_think', [K(0, 0), K(24, -6), K(72, 6), K(96, 0)], 96);
  tailLoop('tail_flick', [K(0, 0), K(4, -20, 'out'), K(10, 0), K(36, 0)], 36);
  tailLoop('tail_stiff', [K(0, -8, 'hold')], 6, false);
  tailLoop('tail_limp', [K(0, 26, 'hold')], 6, false);
  tailLoop('tail_low', [K(0, 12, 'hold')], 6, false);
  tailLoop('tail_still', [K(0, 0, 'hold')], 6, false);
  A.push(over('blink', 240, true, { 'eyes.sy': [K(0, 100, 'hold'), K(200, 100, 'in'), K(204, 8, 'out'), K(209, 100, 'hold'), K(240, 100, 'hold')] }));
  A.push(over('eyes_open', 6, false, { 'eyes.sy': [K(0, 100, 'hold')] }));
  A.push(over('breath', 144, true, { 'body.sy': [K(0, 100, 'sine'), K(72, 103, 'sine'), K(144, 100)] }));
  A.push(over('breath_still', 6, false, { 'body.sy': [K(0, 100, 'hold')] }));

  // talking: the mouth cycles open / round / open / closed like speech, with a light head bob
  {
    const seq = [['happy', 0], ['shocked', 6], ['happy', 10], ['sleepy', 16], ['shocked', 20], ['happy', 26], ['sleepy', 32]];
    const t = {};
    for (const v of MOODS) t[`mouth_${v}.op`] = [...seq.map(([s, f]) => [f, s === v ? 100 : 0, 'hold']), [40, v === 'happy' ? 100 : 0, 'hold']];
    t['head.dy'] = [K(0, 0), K(5, 1), K(10, 0), K(20, 1), K(26, 0), K(33, 1), K(40, 0)];
    A.push(over('talk', 40, true, t));
  }

  // gestures (one-shot)
  A.push(over('g_wave', 100, false, {
    'armR.dx': [K(0, 0), K(14, 30, 'out'), K(84, 30), K(100, 0)], 'armR.dy': [K(0, 0), K(14, -50, 'out'), K(84, -50), K(100, 0)],
    'armR.rot': [K(0, 0), K(14, 70, 'out'), ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => K(22 + i * 8, i % 2 ? 50 : 82, 'sine')), K(88, 61), K(100, 0)],
    'head.rot': [K(0, 0), K(16, 6, 'out'), K(84, 6), K(100, 0)], 'tag.rot': [K(0, 0), K(16, -6), K(30, 4), K(44, 0), K(100, 0)],
    'root.dy': [K(0, 0), K(8, -3, 'out'), K(16, 0), K(100, 0)],
  }));
  A.push(over('g_nod', 48, false, {
    'head.dy': [K(0, 0), K(8, 5, 'out'), K(16, -1), K(24, 4, 'out'), K(32, 0), K(48, 0)],
    'head.rot': [K(0, 0), K(8, 2), K(24, 1), K(48, 0)], 'eyes.dy': [K(0, 0), K(8, 1.5), K(32, 0), K(48, 0)],
    ...ears([K(0, 0), K(10, 8, 'out'), K(18, -3), K(26, 6, 'out'), K(36, 0), K(48, 0)]),
  }));
  A.push(over('g_shake', 54, false, {
    'head.rot': [K(0, 0), K(8, -9, 'out'), K(16, 8), K(24, -7), K(32, 5), K(42, -2), K(54, 0)],
    'eyes.dx': [K(0, 0), K(8, -2), K(16, 2), K(24, -2), K(32, 1.5), K(42, 0), K(54, 0)],
    'earL.rot': [K(0, 0), K(12, 9), K(20, -8), K(28, 7), K(36, -4), K(46, 0), K(54, 0)],
    'earR.rot': [K(0, 0), K(12, 9), K(20, -8), K(28, 7), K(36, -4), K(46, 0), K(54, 0)],
  }));
  const spinT = (dur) => ({
    // a key's ease drives the segment AFTER it: accelerate into edge-on, whip out of it
    'root.sx': [K(0, 100), K(6, 108, 'in'), K(16, 0, 'out'), K(26, -100, 'in'), K(36, 0, 'out'), K(46, 100), K(54, 96), K(dur, 100)],
    'root.dy': [K(0, 0), K(8, 0, 'out'), K(26, -14, 'in'), K(46, 0, 'out'), K(dur, 0)],
    'root.sy': [K(0, 100), K(6, 92, 'out'), K(14, 106), K(46, 92, 'out'), K(54, 103), K(dur, 100)],
  });
  A.push(over('g_spin', 60, false, spinT(60)));
  A.push(over('g_jump', 56, false, Object.assign(hop(0, 28, 12), {
    'armL.dy': [K(0, 0), K(14, -16, 'out'), K(38, 0, 'out'), K(56, 0)], 'armR.dy': [K(0, 0), K(14, -16, 'out'), K(38, 0, 'out'), K(56, 0)],
    'armL.rot': [K(0, 0), K(14, 30, 'out'), K(38, 0), K(56, 0)], 'armR.rot': [K(0, 0), K(14, -30, 'out'), K(38, 0), K(56, 0)],
    ...ears([K(0, 0), K(12, 10), K(26, -12, 'out'), K(38, 12, 'out'), K(48, 0), K(56, 0)]),
    'tag.rot': [K(0, 0), K(14, -10), K(38, 16, 'out'), K(48, -6), K(56, 0)],
  })));

  // ---- revamp R1 (2026-11-12) ----
  // carry: a payment ticket pops into the mouth, a proud little trot, then the head dips and the
  // ticket drops into the list below. Played when a new SMS spend lands while Today is open.
  A.push(over('g_carry', 96, false, {
    'prop_ticket.op': [K(0, 0, 'hold'), K(4, 0), K(10, 100), K(66, 100, 'in'), K(84, 0, 'hold'), K(96, 0, 'hold')],
    'prop_ticket.dy': [K(0, -6, 'hold'), K(4, -6, 'out'), K(12, 0), K(62, 0, 'in'), K(84, 40, 'hold'), K(96, 0, 'hold')],
    'head.dy': [K(0, 0), K(8, -2, 'out'), K(16, 0), K(24, -1.5), K(32, 0), K(40, -1.5), K(48, 0), K(56, 6, 'out'), K(70, 6), K(84, 0), K(96, 0)],
    'head.rot': [K(0, 0), K(12, 4, 'out'), K(48, 4), K(58, -5, 'out'), K(76, -5), K(90, 0), K(96, 0)],
    'root.dx': [K(0, 0), K(14, 3), K(26, -2), K(38, 2), K(50, 0), K(96, 0)],
    'root.dy': [K(0, 0), K(14, -3, 'out'), K(20, 0), K(32, -3, 'out'), K(38, 0), K(96, 0)],
    'tag.rot': [K(0, 0), K(14, 8), K(26, -6), K(38, 5), K(50, 0), K(96, 0)],
    ...ears([K(0, 0), K(10, -6, 'out'), K(50, -6), K(62, 4), K(80, 0), K(96, 0)]),
  }));
  // stamp: the right paw rises, then slams down beside the pup and leaves a lemon check mark.
  // Played on each decision in the review pile.
  A.push(over('g_stamp', 60, false, {
    'armR.dx': [K(0, 0), K(12, 22, 'out'), K(18, 24, 'in'), K(22, 18, 'out'), K(32, 18), K(48, 0), K(60, 0)],
    'armR.dy': [K(0, 0), K(12, -58, 'out'), K(18, -62, 'in'), K(22, 8, 'out'), K(32, 8), K(48, 0), K(60, 0)],
    'armR.rot': [K(0, 0), K(12, -110, 'out'), K(18, -118, 'in'), K(22, -20, 'out'), K(32, -20), K(48, 0), K(60, 0)],
    'root.sy': [K(0, 100), K(12, 103), K(18, 104, 'in'), K(22, 92, 'out'), K(30, 102), K(40, 100), K(60, 100)],
    'root.sx': [K(0, 100), K(18, 98, 'in'), K(22, 106, 'out'), K(30, 99), K(40, 100), K(60, 100)],
    'head.rot': [K(0, 0), K(12, -4), K(22, 5, 'out'), K(36, 0), K(60, 0)],
    'fx_stamp.op': [K(0, 0, 'hold'), K(21, 0, 'hold'), K(22, 100, 'hold'), K(60, 100, 'hold')],
    'fx_stamp_mark.op': [K(0, 0, 'hold'), K(21, 0), K(24, 100), K(46, 100, 'in'), K(60, 0, 'hold')],
    'fx_stamp_mark.sx': [K(0, 150, 'hold'), K(22, 150, 'out'), K(30, 100), K(60, 100, 'hold')],
    'fx_stamp_mark.sy': [K(0, 150, 'hold'), K(22, 150, 'out'), K(30, 100), K(60, 100, 'hold')],
    ...ears([K(0, 0), K(12, -5), K(22, 8, 'out'), K(34, 0), K(60, 0)]),
  }));
  // search: nose to the ground, sniffing side to side with a little trot and rising scent wisps.
  // A layer state (`searching`), not a gesture: it lasts as long as a scan or search runs.
  A.push(over('search', 60, true, {
    'head.dy': osc(30, 1.2, { center: 13, frames: 60 }), 'eyes.dy': [K(0, 5, 'hold')],
    'head.rot': osc(60, 8), 'eyes.dx': osc(60, 3),
    // a small, concentrating mouth instead of the big smile
    ...Object.fromEntries(MOODS.map(v => [`mouth_${v}.op`, [K(0, v === 'thinking' ? 100 : 0, 'hold')]])),
    'nose.sx': [K(0, 100), K(4, 112, 'out'), K(8, 100), K(12, 112, 'out'), K(16, 100), K(30, 100), K(34, 112, 'out'), K(38, 100), K(42, 112, 'out'), K(46, 100), K(60, 100)],
    'nose.sy': [K(0, 100), K(4, 92, 'out'), K(8, 100), K(12, 92, 'out'), K(16, 100), K(30, 100), K(34, 92, 'out'), K(38, 100), K(42, 92, 'out'), K(46, 100), K(60, 100)],
    'root.dx': osc(30, 1.4, { frames: 60 }), 'armL.dy': osc(30, 2.2, { frames: 60 }), 'armR.dy': osc(30, 2.2, { phase: 2, frames: 60 }),
    'fx_search.op': [K(0, 100, 'hold')],
    'fx_search_w0.op': cyc([K(0, 0), K(10, 100), K(22, 100), K(30, 0, 'hold'), K(60, 0, 'hold')], 60, 0, 60),
    'fx_search_w0.dy': cyc([K(0, 4, 'out'), K(30, -8, 'hold'), K(60, 4, 'hold')], 60, 0, 60),
    'fx_search_w1.op': cyc([K(0, 0), K(10, 100), K(22, 100), K(30, 0, 'hold'), K(60, 0, 'hold')], 60, 30, 60),
    'fx_search_w1.dy': cyc([K(0, 4, 'out'), K(30, -8, 'hold'), K(60, 4, 'hold')], 60, 30, 60),
    ...ears([K(0, -10, 'hold')]),
  }));
  // reduced motion: the same nose-down pose, held still
  A.push(over('search_still', 6, false, { 'head.dy': [K(0, 13, 'hold')], 'eyes.dy': [K(0, 5, 'hold')], ...ears([K(0, -10, 'hold')]),
    ...Object.fromEntries(MOODS.map(v => [`mouth_${v}.op`, [K(0, v === 'thinking' ? 100 : 0, 'hold')]])) }));

  // ---- Rive pack 2 (2026-11-17): one gesture per scenario, so each screen's moment has its own
  // motion instead of a generic jump or nod. Every track ends on its rest value: the Gesture
  // layer's `rest` state keys nothing, so whatever a gesture leaves behind would stay.

  // payday (A3): money in. Coins rain down flipping, the middle one bonks the pup on the head and
  // pops off, the pup hops with joy and struts. Entry ticket for income, salary on Today.
  {
    const START = [0, 10, 4, 14, 8], t = { ...faceSet('celebrate', 'happy', null) };
    START.forEach((s, i) => {
      const n = `fx_payday_c${i}`;
      if (i === 2) {
        t[`${n}.dy`] = seq([K(0, 0, 'hold'), K(s, 0, 'in'), K(s + 18, 26, 'out'), K(s + 30, 8, 'in'), K(s + 40, 20, 'hold'), K(120, 0, 'hold')]);
        t[`${n}.op`] = seq([K(0, 0, 'hold'), K(s, 0), K(s + 4, 100), K(s + 30, 100), K(s + 40, 0, 'hold'), K(120, 0, 'hold')]);
      } else {
        t[`${n}.dy`] = seq([K(0, 0, 'hold'), K(s, 0, 'in'), K(s + 54, 150, 'hold'), K(120, 0, 'hold')]);
        t[`${n}.op`] = seq([K(0, 0, 'hold'), K(s, 0), K(s + 4, 100), K(s + 40, 100, 'in'), K(s + 54, 0, 'hold'), K(120, 0, 'hold')]);
      }
      const flips = []; for (let f = 0; f <= 48; f += 8) flips.push(K(s + f, f % 16 ? -100 : 100, 'sine'));
      t[`${n}.sx`] = seq([K(0, 100, 'hold'), ...flips, K(120, 100, 'hold')]);
    });
    A.push(over('g_payday', 120, false, Object.assign(t, hop(30, 14, 9), {
      'fx_payday.op': [K(0, 100, 'hold'), K(118, 100, 'hold'), K(120, 0, 'hold')],
      'head.dy': [K(0, 0), K(8, -3, 'out'), K(22, -3, 'in'), K(26, 3, 'out'), K(36, 0), K(66, -1.5), K(76, 0), K(86, -1.5), K(96, 0), K(120, 0)],
      'head.rot': [K(0, 0), K(56, 0), K(66, 4), K(76, -4), K(86, 4), K(96, -4), K(106, 0), K(120, 0)],
      'root.dx': [K(0, 0), K(56, 0), K(66, 3), K(76, -3), K(86, 3), K(96, -3), K(106, 0), K(120, 0)],
      ...arms('dy', [K(0, 0), K(10, -18, 'out'), K(40, -18), K(54, 0), K(120, 0)]),
      ...arms('rot', [K(0, 0), K(10, 30, 'out'), K(40, 30), K(54, 0), K(120, 0)]),
      'tag.rot': [K(0, 0), K(30, -10), K(44, 16, 'out'), K(56, -8), K(70, 6), K(84, 0), K(120, 0)],
      ...ears([K(0, 0), K(8, -8, 'out'), K(24, 6, 'out'), K(34, -4), K(46, 0), K(120, 0)]),
    })));
  }

  // tagSpin (A7): the ₹ tag on the collar flips like a tossed coin and glints; the pup looks down
  // at it, proud. Money back (refund), money saved, own transfers found.
  {
    const glint = s => ({
      op: [K(0, 0, 'hold'), K(s, 0), K(s + 4, 100), K(s + 16, 100), K(s + 22, 0, 'hold'), K(80, 0, 'hold')],
      sc: [K(0, 40, 'hold'), K(s, 40, 'out'), K(s + 8, 130), K(s + 22, 60, 'hold'), K(80, 40, 'hold')],
      rot: [K(0, 0, 'hold'), K(s, 0), K(s + 22, 90, 'hold'), K(79, 90, 'hold'), K(80, 0, 'hold')],
    });
    const g0 = glint(28), g1 = glint(38);
    A.push(over('g_tagSpin', 80, false, {
      ...faceSet('happy', 'happy', null),
      'tag.sx': [K(0, 100), K(8, 100, 'in'), K(16, -100, 'sine'), K(24, 100, 'sine'), K(32, -100, 'sine'), K(40, 100, 'out'), K(80, 100)],
      'tag.rot': [K(0, 0), K(6, -8, 'out'), K(40, 0), K(48, 10, 'out'), K(58, -6), K(68, 2), K(80, 0)],
      'fx_tag.op': [K(0, 0, 'hold'), K(10, 100, 'hold'), K(78, 100, 'hold'), K(80, 0, 'hold')],
      'fx_tag_shine0.op': g0.op, 'fx_tag_shine0.sx': g0.sc, 'fx_tag_shine0.sy': g0.sc, 'fx_tag_shine0.rot': g0.rot,
      'fx_tag_shine1.op': g1.op, 'fx_tag_shine1.sx': g1.sc, 'fx_tag_shine1.sy': g1.sc, 'fx_tag_shine1.rot': g1.rot,
      'head.dy': [K(0, 0), K(10, 4, 'out'), K(56, 4), K(70, 0), K(80, 0)],
      'head.rot': [K(0, 0), K(10, -3, 'out'), K(56, -3), K(70, 0), K(80, 0)],
      'eyes.dy': [K(0, 0), K(10, 4, 'out'), K(56, 4), K(70, 0), K(80, 0)],
      'root.sy': [K(0, 100), K(40, 100), K(46, 104, 'out'), K(60, 100), K(80, 100)],
      ...ears([K(0, 0), K(10, -6, 'out'), K(46, 8, 'out'), K(60, 0), K(80, 0)]),
    }));
  }

  // point (A9): the left paw points down and to the left, where the thing to do is (the pup sits
  // to the right of its bubble and above the page), with two little jabs and speed dashes.
  // "Tap Category", a pile waiting for stamps, a bill due, no budget yet.
  // The arm stretches into a forearm from the shoulder (about 66,146) to a paw at about 18,164: 20°
  // below the horizon, high enough to stay above the paper on every perch (a sheet hides the lowest
  // tenth of the pup). The group's scale acts along its own axis while the drawn arm leans 24°
  // inside it, so the group turns 54° for the forearm to land at 70°.
  A.push(over('g_point', 84, false, {
    'armL.dx': [K(0, 0), K(10, -28, 'out'), K(24, -28), K(28, -32, 'out'), K(34, -28), K(42, -32, 'out'), K(48, -28), K(70, -28, 'in'), K(84, 0)],
    'armL.dy': [K(0, 0), K(10, -7, 'out'), K(70, -7, 'in'), K(84, 0)],
    'armL.rot': [K(0, 0), K(10, 54, 'out'), K(70, 54, 'in'), K(84, 0)],
    'armL.sy': [K(0, 100), K(10, 160, 'out'), K(70, 160, 'in'), K(84, 100)],
    'armL.sx': [K(0, 100), K(10, 92, 'out'), K(70, 92, 'in'), K(84, 100)],
    'root.rot': [K(0, 0), K(10, -2, 'out'), K(70, -2), K(84, 0)],
    'head.rot': [K(0, 0), K(10, -6, 'out'), K(70, -6), K(84, 0)],
    'eyes.dx': [K(0, 0), K(8, -3.5, 'out'), K(70, -3.5), K(84, 0)],
    'eyes.dy': [K(0, 0), K(8, 2, 'out'), K(70, 2), K(84, 0)],
    'earL.rot': [K(0, 0), K(10, -8, 'out'), K(70, -8), K(84, 0)],
    'earR.rot': [K(0, 0), K(10, 4, 'out'), K(70, 4), K(84, 0)],
    'fx_point.op': [K(0, 0, 'hold'), K(12, 100, 'hold'), K(70, 100, 'hold'), K(72, 0, 'hold'), K(84, 0, 'hold')],
    'fx_point_dash.op': [K(0, 0, 'hold'), K(26, 0), K(29, 100), K(36, 0), K(40, 0), K(43, 100), K(50, 0), K(84, 0, 'hold')],
    'fx_point_dash.dx': [K(0, 0, 'hold'), K(26, 4), K(30, -3, 'out'), K(36, -6), K(40, 4), K(44, -3, 'out'), K(50, -6), K(84, 0, 'hold')],
  }));

  // highFive (A10): a paw goes up high and waits with a wiggle, then slaps with a star burst and a
  // little bounce. Pile cleared, every bill paid, the month done on budget.
  {
    const t = {};
    // open, sparkly eyes while waiting; squeezed with joy from the slap on
    for (const v of MOODS) t[`eyes_${v}.op`] = [[0, v === 'idle' ? 100 : 0, 'hold'], [42, v === 'celebrate' ? 100 : 0, 'hold']];
    for (const v of MOODS) t[`mouth_${v}.op`] = [[0, v === 'happy' ? 100 : 0, 'hold']];
    for (const v of BROWS) t[`brows_${v}.op`] = [[0, 0, 'hold']];
    // The arm stretches up and out from the shoulder (about 134,137) to a paw past the head (about
    // 170,86): the group turns 48° so the stretched arm (drawn at -24° inside it) leans 35°.
    A.push(over('g_highFive', 90, false, Object.assign(t, {
      'armR.dx': [K(0, 0), K(12, 22, 'out'), K(40, 22), K(44, 18, 'out'), K(52, 22), K(66, 22, 'in'), K(82, 0), K(90, 0)],
      'armR.dy': [K(0, 0), K(12, -51, 'out'), K(40, -51), K(44, -55, 'out'), K(52, -51), K(66, -51, 'in'), K(82, 0), K(90, 0)],
      'armR.rot': [K(0, 0), K(12, 48, 'out'), K(18, 42), K(24, 54), K(30, 42), K(36, 52), K(40, 48), K(44, 36, 'out'), K(52, 48), K(66, 48, 'in'), K(82, 0), K(90, 0)],
      'armR.sy': [K(0, 100), K(12, 200, 'out'), K(66, 200, 'in'), K(82, 100), K(90, 100)],
      'armR.sx': [K(0, 100), K(12, 94, 'out'), K(66, 94, 'in'), K(82, 100), K(90, 100)],
      'root.sy': [K(0, 100), K(10, 104, 'out'), K(40, 104), K(44, 94, 'out'), K(52, 102), K(60, 100), K(90, 100)],
      'root.sx': [K(0, 100), K(40, 99), K(44, 105, 'out'), K(52, 99), K(60, 100), K(90, 100)],
      'root.dy': [K(0, 0), K(44, 0), K(50, -6, 'out'), K(58, 0, 'in'), K(90, 0)],
      'head.rot': [K(0, 0), K(12, 5, 'out'), K(40, 5), K(44, 8, 'out'), K(56, 4), K(76, 0), K(90, 0)],
      'eyes.dx': [K(0, 0), K(12, 3, 'out'), K(66, 3), K(80, 0), K(90, 0)],
      'eyes.dy': [K(0, 0), K(12, -3, 'out'), K(66, -3), K(80, 0), K(90, 0)],
      'fx_highfive.op': [K(0, 0, 'hold'), K(41, 0, 'hold'), K(42, 100, 'hold'), K(70, 100, 'hold'), K(72, 0, 'hold'), K(90, 0, 'hold')],
      'fx_highfive_burst.sx': [K(0, 50, 'hold'), K(42, 50, 'out'), K(50, 125), K(64, 100), K(70, 100, 'hold'), K(90, 50, 'hold')],
      'fx_highfive_burst.sy': [K(0, 50, 'hold'), K(42, 50, 'out'), K(50, 125), K(64, 100), K(70, 100, 'hold'), K(90, 50, 'hold')],
      'fx_highfive_burst.op': [K(0, 0, 'hold'), K(42, 100, 'hold'), K(56, 100, 'in'), K(70, 0, 'hold'), K(90, 0, 'hold')],
      ...ears([K(0, 0), K(12, -6, 'out'), K(40, -6), K(44, 10, 'out'), K(56, -4), K(70, 0), K(90, 0)]),
    })));
  }

  // poke reactions (one picked at random) and petting: they switch to a happy face while playing
  const happyFace = { ...faceSet('happy', 'happy', null) };
  A.push(over('poke_giggle', 42, false, {
    ...happyFace,
    'root.sy': [K(0, 100), K(5, 87, 'out'), K(12, 106), K(20, 97), K(28, 101), K(42, 100)], 'root.sx': [K(0, 100), K(5, 111, 'out'), K(12, 96), K(20, 102), K(28, 99), K(42, 100)],
    'head.rot': [K(0, 0), K(8, 3), K(12, -3), K(16, 3), K(20, -2.4), K(24, 2), K(28, -1.4), K(32, 1), K(42, 0)],
    ...ears([K(0, 0), K(5, 10, 'out'), K(14, -5), K(24, 2), K(42, 0)]),
  }));
  A.push(over('poke_hop', 56, false, {
    ...happyFace, ...hop(0, 18, 11), 'fx_pet.op': [K(0, 100, 'hold'), K(56, 100, 'hold')],
    'fx_pet_heart0.dy': [K(0, 6, 'out'), K(56, -20)], 'fx_pet_heart0.op': [K(0, 0), K(10, 100), K(40, 100), K(56, 0)],
    'fx_pet_heart1.dy': [K(0, 6, 'out'), K(8, 6, 'out'), K(56, -16)], 'fx_pet_heart1.op': [K(0, 0), K(8, 0), K(18, 100), K(44, 100), K(56, 0)],
    ...ears([K(0, 0), K(12, 10), K(26, -12, 'out'), K(38, 12, 'out'), K(48, 0), K(56, 0)]),
  }));
  A.push(over('poke_spin', 60, false, { ...happyFace, ...spinT(60) }));
  A.push(over('pet', 48, true, {
    ...faceSet('happy', 'happy', null), 'fx_pet.op': [K(0, 100, 'hold')],
    'head.rot': osc(48, 2.5, { center: 8 }), 'head.dy': [K(0, 2, 'hold')],
    'tail.rot': [K(0, -14, 'sine'), K(6, 14, 'sine'), K(12, -14)].concat([18, 24, 30, 36, 42, 48].map((f, i) => K(f, i % 2 ? -14 : 14, 'sine'))),
    'root.sy': osc(48, 1.5, { center: 100, phase: 1 }),
    ...ears([K(0, 18, 'hold')]),
    'fx_pet_heart0.dy': [K(0, 6, 'out'), K(48, -20, 'hold')], 'fx_pet_heart0.op': [K(0, 0), K(8, 100), K(36, 100), K(48, 0, 'hold')],
    'fx_pet_heart1.dy': cyc([K(0, 6, 'out'), K(47, -16, 'hold'), K(48, 6)], 48, 24, 48), 'fx_pet_heart1.op': cyc([K(0, 0), K(8, 100), K(36, 100), K(48, 0, 'hold')], 48, 24, 48),
  }));
  A.push(over('rest', 6, false, {})); // empty: used by override layers when idle

  // ======================= STATE MACHINE =======================
  // when: { mood, rm (reducedMotion), changed (trigger), poke, petting, talking, <gesture> }
  const ACT = { idle: 'idle_a', happy: 'happy_act', celebrate: 'celebrate_in', shocked: 'shocked_in', faint: 'faint_in',
    irritated: 'irritated_act', concerned: 'concerned_act', thinking: 'thinking_act', sleepy: 'sleepy_in', disappointed: 'disappointed_act' };
  const TAIL = { idle: 'tail_slow', happy: 'tail_fast', celebrate: 'tail_fast', shocked: 'tail_stiff', faint: 'tail_limp',
    irritated: 'tail_flick', concerned: 'tail_low', thinking: 'tail_think', sleepy: 'tail_still', disappointed: 'tail_low' };
  const BLINKS = ['idle', 'concerned', 'thinking', 'irritated', 'disappointed'];
  const GESTURES = ['wave', 'nod', 'shake', 'spin', 'jump', 'carry', 'stamp', 'payday', 'tagSpin', 'point', 'highFive'];
  const LAYERS = [
    { name: 'Face', entry: MOODS.map(m => ({ to: `face_${m}`, when: { mood: m } })),
      any: MOODS.map(m => ({ to: `face_${m}`, when: { mood: m }, ms: 0 })), exits: [] },
    { name: 'Pose',
      // Entry picks the right pose for whatever mood the app starts in; after that, mood changes
      // arrive via the `changed` trigger (fired by a listener) so intros play exactly once.
      // Idle is the fallback (last, no mood condition), so an unset mood still lands on a live pose.
      entry: [...MOODS.filter(m => m !== 'idle').map(m => ({ to: ACT[m], when: { mood: m, rm: false } })),
              ...MOODS.filter(m => m !== 'idle').map(m => ({ to: `pose_${m}`, when: { mood: m, rm: true } })),
              { to: ACT.idle, when: { rm: false } }, { to: 'pose_idle', when: { rm: true } }],
      any: [...MOODS.map(m => ({ to: ACT[m], when: { mood: m, rm: false, changed: true }, ms: 220 })),
            ...MOODS.map(m => ({ to: `pose_${m}`, when: { mood: m, rm: true, changed: true }, ms: 220 }))],
      exits: [{ from: 'celebrate_in', to: 'celebrate_act', ms: 0 }, { from: 'shocked_in', to: 'shocked_act', ms: 80 },
              { from: 'faint_in', to: 'faint_act', ms: 120 }, { from: 'sleepy_in', to: 'sleepy_act', ms: 150 },
              { from: 'idle_a', to: 'idle_b', ms: 400, random: true }, { from: 'idle_a', to: 'idle_c', ms: 300, random: true },
              { from: 'idle_b', to: 'idle_a', ms: 300 }, { from: 'idle_c', to: 'idle_a', ms: 300 }] },
    { name: 'Tail', entry: [{ to: 'tail_slow' }],
      any: [...MOODS.map(m => ({ to: TAIL[m], when: TAIL[m] === 'tail_still' ? { mood: m } : { mood: m, rm: false }, ms: 200 })), { to: 'tail_still', when: { rm: true }, ms: 200 }], exits: [] },
    { name: 'Blink', entry: [{ to: 'eyes_open' }],
      any: [...MOODS.map(m => ({ to: BLINKS.includes(m) ? 'blink' : 'eyes_open', when: BLINKS.includes(m) ? { mood: m, rm: false } : { mood: m }, ms: 0 })), { to: 'eyes_open', when: { rm: true }, ms: 0 }], exits: [] },
    { name: 'Breath', entry: [{ to: 'breath' }], any: [{ to: 'breath', when: { rm: false }, ms: 300 }, { to: 'breath_still', when: { rm: true }, ms: 300 }], exits: [] },
    // revamp R1: nose-down sniffing while a scan or search runs
    { name: 'Search', entry: [{ to: 'rest' }], any: [{ to: 'search', when: { searching: true, rm: false }, ms: 150 },
      { to: 'search_still', when: { searching: true, rm: true }, ms: 0 }, { to: 'rest', when: { searching: false }, ms: 200 }], exits: [] },
    { name: 'Talk', entry: [{ to: 'rest' }], any: [{ to: 'talk', when: { talking: true }, ms: 60 }, { to: 'rest', when: { talking: false }, ms: 60 }], exits: [] },
    { name: 'Gesture', entry: [{ to: 'rest' }], any: GESTURES.map(g => ({ to: `g_${g}`, when: { [g]: true }, ms: 0 })),
      exits: GESTURES.map(g => ({ from: `g_${g}`, to: 'rest', ms: 0 })) },
    { name: 'Poke', entry: [{ to: 'rest' }], randomAny: true,
      any: ['poke_giggle', 'poke_hop', 'poke_spin'].map(p => ({ to: p, when: { poke: true }, ms: 0 })),
      exits: ['poke_giggle', 'poke_hop', 'poke_spin'].map(p => ({ from: p, to: 'rest', ms: 0 })) },
    { name: 'Pet', entry: [{ to: 'rest' }], any: [{ to: 'pet', when: { petting: true }, ms: 150 }, { to: 'rest', when: { petting: false }, ms: 200 }], exits: [] },
  ];
  // View-model properties beyond `mood`.
  const PROPS = { booleans: ['reducedMotion', 'petting', 'talking', 'searching'], numbers: ['lookX', 'lookY'], triggers: ['changed', 'poke', ...GESTURES] };
  // Look-follow: lookX/lookY (-1..1) drive these through data binding (formula converters).
  // k for `rot` is in DEGREES here; the Rive build converts it to radians (the runtime unit).
  const LOOK = [{ node: 'headLook', ch: 'rot', k: 7, from: 'lookX' }, { node: 'headLook', ch: 'dx', k: 2.5, from: 'lookX' },
    { node: 'eyesLook', ch: 'dx', k: 3.5, from: 'lookX' }, { node: 'eyesLook', ch: 'dy', k: 2.5, from: 'lookY' }];

  const api = { FPS, MOODS, RIG, EASE, ANIMS: A, LAYERS, PROPS, LOOK, GESTURES, CORE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Motion = api;
})(typeof window !== 'undefined' ? window : globalThis);
