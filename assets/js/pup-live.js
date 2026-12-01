/*
 * The Indie Pup, live on the web page.
 *
 * The artwork and every animation come from the app's own rig: pup.js (drawing) and motion.js
 * (keyframes and the state machine). This file plays them in real time, the way the app's Rive
 * file does: moods, gestures, pokes, a look that follows the pointer, and a still pose when the
 * visitor asks for reduced motion. Adapted from the showcase film's deterministic player.
 *
 *   const pup = TallisPup.mount(el, { mood: 'happy' });
 *   pup.mood('thinking'); pup.gesture('g_wave'); pup.poke(); pup.lookAt(x, y);
 */
(function (root) {
  'use strict';
  const M = root.Motion, P = root.Pup.parts;
  const FPS = M.FPS, MOODS = M.MOODS, RIG = M.RIG;
  const AN = Object.fromEntries(M.ANIMS.map((a) => [a.name, a]));
  const reduce = root.matchMedia ? root.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  function bez(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = (t) => ((ax * t + bx) * t + cx) * t, sy = (t) => ((ay * t + by) * t + cy) * t, dsx = (t) => (3 * ax * t + 2 * bx) * t + cx;
    return (x) => { let t = x; for (let i = 0; i < 8; i++) { const d = dsx(t); if (Math.abs(d) < 1e-6) break; t -= (sx(t) - x) / d; t = Math.min(1, Math.max(0, t)); } return sy(t); };
  }
  const EF = Object.fromEntries(Object.entries(M.EASE).map(([k, v]) => [k, Array.isArray(v) ? bez(...v) : null]));
  function sample(keys, t) {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 0; i < keys.length - 1; i++) {
      const [f0, v0, e] = keys[i], [f1, v1] = keys[i + 1];
      if (t >= f0 && t <= f1) { if (e === 'hold') return t === f1 ? v1 : v0; const u = (t - f0) / (f1 - f0); const w = e === 'lin' ? u : EF[e](u); return v0 + (v1 - v0) * w; }
    }
    return keys[keys.length - 1][1];
  }
  function animValues(name, f) {
    const a = AN[name], out = {};
    if (!a) return out;
    const tt = a.loop ? ((f % a.frames) + a.frames) % a.frames : Math.min(f, a.frames);
    for (const [ch, keys] of Object.entries(a.tracks)) out[ch] = sample(keys, tt);
    return out;
  }

  function markup() {
    const g = (n, inner) => `<g data-n="${n}">${inner}</g>`;
    const v = (prefix, fn, list) => list.map((m) => { const s = fn(m); return s ? `<g data-n="${prefix}_${m}" opacity="${m === 'idle' ? 1 : 0}">${s}</g>` : ''; }).join('');
    const a = P.arms([70, 162, 24]);
    return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">${root.Pup.SHADE_DEFS}
    ${g('shadow', '<ellipse cx="100" cy="191" rx="58" ry="7" fill="#000" opacity=".08"/>')}
    ${g('root', `${g('tail', P.tail())}${g('body', P.bodyShape())}${P.feet()}
      ${g('head', g('headLook', `${g('earL', P.ear('L', 0))}${g('earR', P.ear('R', 0))}${P.head()}${g('blush', P.blush('idle'))}
        ${v('brows', P.brows, MOODS)}${g('eyes', g('eyesLook', v('eyes', P.eyes, MOODS)))}${g('nose', P.nose())}${v('mouth', P.mouth, MOODS)}<g data-n="prop_ticket" opacity="0">${P.ticket()}</g>`))}
      ${P.collar()}${g('tag', P.tag())}${g('armL', a.L)}${g('armR', a.R)}
      <g data-n="paw_chin" opacity="0">${P.chinPaw()}</g><g data-n="wag_lines" opacity="0">${P.wagLines()}</g>`)}
    <g>${MOODS.filter((m) => m !== 'idle').map((m) => `<g data-n="fx_${m}" opacity="0">${P.fx(m)}</g>`).join('')}<g data-n="fx_pet" opacity="0">${P.fx('pet')}</g><g data-n="fx_stamp" opacity="0">${P.fx('stamp')}</g><g data-n="fx_search" opacity="0">${P.fx('search')}</g>${['payday', 'tag', 'point', 'highfive'].map((f) => `<g data-n="fx_${f}" opacity="0">${P.fx(f)}</g>`).join('')}</g>
  </svg>`;
  }

  // Pivots need a laid-out SVG: measure off-screen first, then move the rig into its seat.
  function build(container) {
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-10000px;top:0;width:200px;height:200px;';
    host.innerHTML = markup();
    document.body.appendChild(host);
    const svg = host.firstElementChild;
    const nodes = {};
    svg.querySelectorAll('[data-n]').forEach((e) => { nodes[e.dataset.n] = e; });
    svg.querySelectorAll('[id^="fx_"],[id^="spiral_"]').forEach((e) => { nodes[e.id] = e; });
    const piv = {};
    for (const [n, e] of Object.entries(nodes)) {
      if (RIG[n]) piv[n] = RIG[n];
      else { const b = e.getBBox(); piv[n] = [b.x + b.width / 2, b.y + b.height / 2]; }
    }
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.style.overflow = 'visible';
    container.appendChild(svg);
    host.remove();
    return { svg, nodes, piv };
  }

  function apply(rig, v) {
    const per = {};
    for (const [ch, x] of Object.entries(v)) { const [n, p] = ch.split('.'); (per[n] = per[n] || {})[p] = x; }
    for (const [n, e] of Object.entries(rig.nodes)) {
      const c = per[n] || {}, [px, py] = rig.piv[n];
      const dx = c.dx || 0, dy = c.dy || 0, r = c.rot || 0, sx = (c.sx ?? 100) / 100, sy = (c.sy ?? 100) / 100;
      if (dx || dy || r || sx !== 1 || sy !== 1) e.setAttribute('transform', `translate(${px + dx} ${py + dy}) rotate(${r}) scale(${sx} ${sy}) translate(${-px} ${-py})`);
      else e.removeAttribute('transform');
      if ('op' in c) e.setAttribute('opacity', Math.max(0, Math.min(1, c.op / 100)));
    }
  }

  // The app's own mood → animation tables (motion.js, STATE MACHINE).
  const ACT = { idle: 'idle_a', happy: 'happy_act', irritated: 'irritated_act', concerned: 'concerned_act', thinking: 'thinking_act', disappointed: 'disappointed_act' };
  const ACT_IN = { celebrate: ['celebrate_in', 'celebrate_act'], shocked: ['shocked_in', 'shocked_act'], faint: ['faint_in', 'faint_act'], sleepy: ['sleepy_in', 'sleepy_act'] };
  const TAIL = { idle: 'tail_slow', happy: 'tail_fast', celebrate: 'tail_fast', shocked: 'tail_stiff', faint: 'tail_limp',
    irritated: 'tail_flick', concerned: 'tail_low', thinking: 'tail_think', sleepy: 'tail_still', disappointed: 'tail_low' };
  const BLINKS = ['idle', 'concerned', 'thinking', 'irritated', 'disappointed'];
  const ORDER = ['Face', 'Pose', 'Tail', 'Blink', 'Breath', 'Talk', 'Gesture'];
  const MIX = 8; // frames of crossfade when a layer changes clip
  const POKES = ['poke_giggle', 'poke_hop', 'poke_spin'];

  function mount(container, opts = {}) {
    const rig = build(container);
    const L = Object.fromEntries(ORDER.map((n) => [n, []]));
    const start = performance.now();
    const clock = () => (performance.now() - start) / 1000;
    let current = 'idle', look = { x: 0, y: 0 }, aim = { x: 0, y: 0 }, busyUntil = 0, visible = true, raf = 0, idleTimer = 0;

    function push(layer, at, clip) {
      const arr = L[layer];
      arr.push([at, clip]);
      if (arr.length > 8) arr.splice(0, arr.length - 8);
    }
    function layer(clips, t) {
      let i = -1;
      for (let k = 0; k < clips.length; k++) if (clips[k][0] <= t + 1e-6) i = k;
      if (i < 0) return {};
      const f = (t - clips[i][0]) * FPS;
      const cur = animValues(clips[i][1], f);
      if (i === 0 || f >= MIX) return cur;
      const prev = animValues(clips[i - 1][1], (t - clips[i - 1][0]) * FPS), w = f / MIX, out = { ...prev };
      for (const [ch, x] of Object.entries(cur)) { const p = ch in prev ? prev[ch] : x; out[ch] = p + (x - p) * w; }
      return out;
    }
    function frame(t) {
      const v = {};
      for (const n of ORDER) if (L[n].length) Object.assign(v, layer(L[n], Math.max(0, t)));
      look.x += (aim.x - look.x) * 0.12;
      look.y += (aim.y - look.y) * 0.12;
      for (const k of M.LOOK) { const key = `${k.node}.${k.ch}`; v[key] = (v[key] || 0) + k.k * (k.from === 'lookX' ? look.x : look.y); }
      apply(rig, v);
    }
    function setMood(m, t = clock()) {
      current = MOODS.includes(m) ? m : 'idle';
      push('Face', t, `face_${current}`);
      if (reduce.matches) {
        push('Pose', t, `pose_${current}`); push('Tail', t, 'tail_still'); push('Blink', t, 'eyes_open'); push('Breath', t, 'breath_still');
        return;
      }
      if (ACT_IN[current]) { push('Pose', t, ACT_IN[current][0]); push('Pose', t + AN[ACT_IN[current][0]].frames / FPS, ACT_IN[current][1]); }
      else push('Pose', t, ACT[current]);
      push('Tail', t, TAIL[current]);
      push('Blink', t, BLINKS.includes(current) ? 'blink' : 'eyes_open');
      push('Breath', t, 'breath');
    }
    function gesture(g) {
      if (reduce.matches || !AN[g]) return false;
      const t = clock();
      if (t < busyUntil) return false;
      const dur = AN[g].frames / FPS;
      push('Gesture', t, g); push('Gesture', t + dur, 'rest');
      busyUntil = t + dur;
      return true;
    }
    function talk(on) {
      if (reduce.matches) return;
      push('Talk', clock(), on ? 'talk' : 'rest');
    }
    function loop() {
      raf = 0;
      if (!visible || document.hidden) return;
      frame(clock());
      raf = requestAnimationFrame(loop);
    }
    function wake() { if (!raf && visible && !document.hidden && !reduce.matches) raf = requestAnimationFrame(loop); }

    // Idle life: the rig's alternate idles now and then, as the app does.
    function idleLife() {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (current === 'idle' && !reduce.matches) {
          const alt = Math.random() < 0.5 ? 'idle_b' : 'idle_c', t = clock();
          push('Pose', t, alt); push('Pose', t + AN[alt].frames / FPS, 'idle_a');
        }
        idleLife();
      }, 7000 + Math.random() * 6000);
    }

    push('Breath', 0, 'breath'); push('Talk', 0, 'rest'); push('Gesture', 0, 'rest');
    setMood(opts.mood || 'idle', 0);
    frame(0);
    idleLife();

    if ('IntersectionObserver' in root) {
      new IntersectionObserver((es) => { visible = es[0].isIntersecting; wake(); }, { rootMargin: '120px' }).observe(container);
    }
    document.addEventListener('visibilitychange', wake);
    if (reduce.addEventListener) reduce.addEventListener('change', () => { setMood(current); frame(clock()); wake(); });
    wake();

    const api = {
      el: container,
      get mood() { return current; },
      setMood(m) { if (m !== current) { setMood(m); if (reduce.matches) frame(clock()); wake(); } return api; },
      gesture(g) { gesture(g); wake(); return api; },
      poke() { gesture(POKES[Math.floor(Math.random() * POKES.length)]); wake(); return api; },
      talk(on) { talk(on); wake(); return api; },
      // x, y in -1..1 relative to the pup
      lookAt(x, y) { aim = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) }; return api; },
    };
    return api;
  }

  root.TallisPup = { mount, reducedMotion: () => reduce.matches };
})(window);
