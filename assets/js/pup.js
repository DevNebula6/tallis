/*
 * FinTrack mascot: the Indie Pup. The single source of truth for its artwork.
 *
 * Used by pup_model_sheet.html (browser) and tool/mascot/export_mascot_svgs.mjs (node).
 * Everything is plain SVG paths and ellipses, with no clipPath, mask or <text>, so the
 * output imports cleanly into Rive and converts cleanly to an Android VectorDrawable.
 * The POSE table holds the per-mood numbers the Rive state machine animates towards.
 */
(function (root) {
  'use strict';

  const PALETTE = {
    coat: '#FBF1E4', tan: '#C98B52', tanDeep: '#A86E3C', earInner: '#F2C9B0', muzzle: '#FFFFFF',
    ink: '#2B1A0E', iris: '#7A4A22', collar: '#E2504C', blush: '#FF8FA3', blushLine: '#F06C86',
    tongue: '#F27C8C', gold: '#F8CB4A', goldDeep: '#D4951C', goldLine: '#E7AE2C', goldInk: '#C98E14',
    sweat: '#8FC9F2', alert: '#E8603A', star: '#F6C445', steam: '#E5DCD3', thought: '#E9DACB', zzz: '#9C8BA8',
    // props (revamp R1): the payment ticket and the review stamp use the app's poster colours
    paper: '#FFF8EC', lemon: '#FFE14D', vermilion: '#FF4F1F',
  };
  const C = PALETTE;

  const MOODS = ['idle', 'happy', 'celebrate', 'shocked', 'faint', 'irritated', 'concerned', 'thinking', 'sleepy', 'disappointed'];

  // Per-mood pose. ear = rotation (deg) of both ears about their base; arms = [x, y, rot] of the
  // left arm (the right arm mirrors it); body = transform on the whole character; tail = wag speed.
  const POSE = {
    idle:      { ear: 0,  arms: [70, 162, 24], body: '',                     eyes: 'sparkle', mouth: 'happy',   tail: 'slow (1.2 s)' },
    happy:     { ear: 0,  arms: [70, 162, 24], body: '',                     eyes: 'happy',   mouth: 'happy',   tail: 'fast (0.25 s)' },
    celebrate: { ear: 0,  arms: [30, 112, 38], body: 'translate(0,-7)',      eyes: 'squeeze', mouth: 'happy',   tail: 'fast (0.2 s)' },
    shocked:   { ear: -6, arms: [34, 138, 62], body: '',                     eyes: 'shocked', mouth: 'o',       tail: 'stiff' },
    faint:     { ear: 40, arms: [70, 162, 24], body: 'rotate(-13 100 190)',  eyes: 'spiral',  mouth: 'wavy',    tail: 'limp' },
    irritated: { ear: 28, arms: [72, 160, 40], body: '',                     eyes: 'lidded',  mouth: 'squiggle', tail: 'flick (0.6 s)' },
    concerned: { ear: 22, arms: [70, 162, 24], body: '',                     eyes: 'watery',  mouth: 'wobble',  tail: 'low, still' },
    thinking:  { ear: 0,  arms: [70, 162, 24], body: '',                     eyes: 'lookUp',  mouth: 'side',    tail: 'slow (1.6 s)' },
    sleepy:    { ear: 32, arms: [70, 162, 24], body: 'translate(0,3)',       eyes: 'closed',  mouth: 'dot',     tail: 'still' },
    // owner decision 2026-11-12: the full range in the default voice, disappointment included
    disappointed: { ear: 34, arms: [72, 164, 16], body: 'translate(0,2)',    eyes: 'sad',     mouth: 'frown',   tail: 'low, still' },
  };

  const F = { y: 94, gap: 25, my: 120, bx: 46, by: 114 }; // face anchors
  const L = 100 - F.gap, R = 100 + F.gap;
  const n1 = v => Math.round(v * 10) / 10;

  // ---------- geometry helpers ----------
  function roundedPoly(pts, r) {
    const toward = (v, p) => { const dx = p[0] - v[0], dy = p[1] - v[1], l = Math.hypot(dx, dy); return [v[0] + dx * r / l, v[1] + dy * r / l]; };
    let d = '';
    pts.forEach((v, i) => {
      const a = toward(v, pts[(i - 1 + pts.length) % pts.length]), b = toward(v, pts[(i + 1) % pts.length]);
      d += `${i ? ' L' : 'M'}${n1(a[0])},${n1(a[1])} Q${v[0]},${v[1]} ${n1(b[0])},${n1(b[1])}`;
    });
    return d + ' Z';
  }
  function ellipsePath(cx, cy, rx, ry, ccw) {
    const s = ccw ? 0 : 1;
    return `M${cx - rx},${cy} A${rx},${ry} 0 1,${s} ${cx + rx},${cy} A${rx},${ry} 0 1,${s} ${cx - rx},${cy} Z`;
  }
  // The head patch: the patch ellipse clamped inside the head, so no clipPath is needed.
  function patchPath() {
    const pts = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      let x = 70 + 30 * Math.cos(a), y = 84 + 28 * Math.sin(a);
      const v = ((x - 100) / 59.2) ** 2 + ((y - 96) / 51.2) ** 2;
      if (v > 1) { const k = 1 / Math.sqrt(v); x = 100 + (x - 100) * k; y = 96 + (y - 96) * k; }
      pts.push(`${n1(x)},${n1(y)}`);
    }
    return 'M' + pts.join(' L') + ' Z';
  }
  // An eye (ellipse) with everything above the line a→b removed: a lowered lid drawn as one path,
  // so the eye needs no fur-coloured cover over it.
  function cutEye(cx, cy, rx, ry, [ax, ay], [bx, by]) {
    const lineY = x => ay + (x - ax) * (by - ay) / (bx - ax), pts = [];
    for (let i = 0; i < 64; i++) {
      const t = (i / 64) * Math.PI * 2, x = cx + rx * Math.cos(t);
      pts.push(`${n1(x)},${n1(Math.max(cy + ry * Math.sin(t), lineY(x)))}`);
    }
    return 'M' + pts.join(' L') + ' Z';
  }
  const EAR_OUTER =[[43.9, 70.5], [48.5, 18.9], [87.6, 50.5]];
  const EAR_INNER = [[54, 58], [56, 34], [74, 50]];

  // ---------- small shared pieces ----------
  const SHADE_DEFS = `<defs><radialGradient id="shade" cx=".36" cy=".28" r=".85">
    <stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/>
    <stop offset=".8" stop-color="#000" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".16"/></radialGradient></defs>`;
  const SH = 'url(#shade)';

  function rupee(x, y, r, color) {
    const s = r / 10;
    const p = (dx, dy) => `${n1(x + dx * s)},${n1(y + dy * s)}`;
    return `<path d="M${p(-4, -6)} H${n1(x + 5 * s)} M${p(-4, -3)} H${n1(x + 5 * s)} M${p(-2, -6)} Q${p(4.5, -6)} ${p(4.5, -2.5)} Q${p(4.5, 1)} ${p(-3, 1)} L${p(4, 6)}"
      stroke="${color}" stroke-width="${n1(1.7 * s)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  function coin(x, y, r, rot = 0, id = '') {
    return `<g${id ? ` id="${id}"` : ''} transform="rotate(${rot} ${x} ${y})">
      <circle cx="${n1(x + r * 0.12)}" cy="${n1(y + r * 0.14)}" r="${r}" fill="${C.goldDeep}"/><circle cx="${x}" cy="${y}" r="${r}" fill="${C.gold}"/>
      <circle cx="${x}" cy="${y}" r="${r}" fill="${SH}"/>
      <circle cx="${x}" cy="${y}" r="${n1(r * 0.72)}" fill="none" stroke="${C.goldLine}" stroke-width="${n1(Math.max(1.2, r * 0.1))}"/>
      ${rupee(x, y, r * 0.62, C.goldInk)}</g>`;
  }
  const strokeAttr = (w, color = C.ink) => `stroke="${color}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;

  // ---------- face parts (each returns inner SVG for one variant) ----------
  function eyes(mood) {
    const both = f => f(L, -1) + f(R, 1), y = F.y, k = C.ink;
    switch (POSE[mood].eyes) {
      case 'squeeze': return both((x, d) => `<path d="M${x + d * 7},${y - 8} L${x - d * 6},${y} L${x + d * 7},${y + 8}" ${strokeAttr(4.6)}/>`);
      case 'happy':   return both(x => `<path d="M${x - 10},${y + 3} Q${x},${y - 9} ${x + 10},${y + 3}" ${strokeAttr(4.6)}/>`);
      case 'closed':  return both(x => `<path d="M${x - 10},${y} Q${x},${y + 7} ${x + 10},${y}" ${strokeAttr(3.8)}/>`);
      case 'shocked': return both(x => `<circle cx="${x}" cy="${y}" r="13" fill="#fff" stroke="${k}" stroke-width="2.4"/>
        <circle cx="${x}" cy="${y}" r="4.6" fill="${k}"/><circle cx="${x - 1.4}" cy="${y - 1.6}" r="1.4" fill="#fff"/>`);
      // each spiral is its own group so it can spin about its own centre
      case 'spiral':  return both((x, d) => `<g id="spiral_${d < 0 ? 'L' : 'R'}"><path d="M${x},${y} m-1.5,0 a1.5,1.5 0 1,1 3,0 a3.2,3.2 0 1,1 -6.4,0 a5,5 0 1,1 10,0 a6.6,6.6 0 1,1 -13.2,0" ${strokeAttr(2.6)}/></g>`);
      case 'sad': {
        // heavy lids sloping down at the outer corners, pupils looking at the floor; the lid is cut
        // into the eye itself (a fur-coloured cover never matched the head's shading)
        const lid = (x, d) => {
          const a = [x - 14, y + (d < 0 ? -3 : 1)], b = [x + 14, y + (d < 0 ? 1 : -3)];
          return `<path d="${cutEye(x, y + 3, 10.5, 12, a, b)}" fill="${k}"/>
          <ellipse cx="${x}" cy="${y + 8}" rx="6.4" ry="4.6" fill="${C.iris}" opacity=".95"/>
          <circle cx="${x - 3}" cy="${y + 6}" r="2.4" fill="#fff"/>
          <path d="M${x - 12},${y + (d < 0 ? -2.4 : 0.6)} L${x + 12},${y + (d < 0 ? 0.6 : -2.4)}" ${strokeAttr(3.2)}/>`;
        };
        return lid(L, -1) + lid(R, 1);
      }
      case 'lidded': {
        // half-closed: the top of each eye cut flat under a straight lid line
        const lid = x => `<path d="${cutEye(x, y + 2, 10, 11, [x - 13, y - 1], [x + 13, y - 1])}" fill="${k}"/>
          <circle cx="${x + 3}" cy="${y + 4}" r="2.6" fill="#fff"/><path d="M${x - 12},${y - 1} H${x + 12}" ${strokeAttr(3.2)}/>`;
        return lid(L) + lid(R);
      }
      default: {
        const look = POSE[mood].eyes === 'lookUp' ? [2.5, -2.5] : [0, 0], wet = POSE[mood].eyes === 'watery' ? 1 : 0;
        return both(x => `<ellipse cx="${x}" cy="${y}" rx="11" ry="13.5" fill="${k}"/>
          <ellipse cx="${x + look[0]}" cy="${y + 5.5 + look[1]}" rx="7" ry="5.6" fill="${C.iris}" opacity=".95"/>
          <circle cx="${x - 3.6 + look[0]}" cy="${y - 5.6 + look[1]}" r="${4.9 + wet}" fill="#fff"/>
          <circle cx="${x + 4 + look[0]}" cy="${y + 4.2 + look[1]}" r="${2.2 + wet}" fill="#fff"/>
          ${wet ? `<circle cx="${x + 5}" cy="${y - 4}" r="1.4" fill="#fff"/>` : ''}`);
      }
    }
  }
  function brows(mood) {
    const y = F.y - 19, w = 10, b = d => `<path d="${d}" ${strokeAttr(3.6)}/>`;
    switch (mood) {
      case 'irritated': return b(`M${L - w},${y - 1} L${L + w},${y + 6}`) + b(`M${R + w},${y - 1} L${R - w},${y + 6}`);
      case 'concerned': return b(`M${L - w},${y + 4} Q${L},${y + 1} ${L + w},${y - 4}`) + b(`M${R + w},${y + 4} Q${R},${y + 1} ${R - w},${y - 4}`);
      case 'thinking':  return b(`M${L - w},${y + 3} Q${L},${y + 1} ${L + w},${y + 3}`) + b(`M${R - w},${y - 1} Q${R},${y - 9} ${R + w},${y - 3}`);
      case 'shocked':   return b(`M${L - w},${y - 3} Q${L},${y - 10} ${L + w},${y - 4}`) + b(`M${R + w},${y - 3} Q${R},${y - 10} ${R - w},${y - 4}`);
      case 'disappointed': return b(`M${L - w},${y + 6} Q${L},${y + 4} ${L + w},${y - 2}`) + b(`M${R + w},${y + 6} Q${R},${y + 4} ${R - w},${y - 2}`);
      default: return '';
    }
  }
  function mouth(mood) {
    const x = 100, y = F.my, st = strokeAttr(2.8);
    switch (POSE[mood].mouth) {
      case 'happy': return `<path d="M${x - 13},${y} Q${x},${y + 22} ${x + 13},${y} Z" fill="${C.ink}"/>
        <path d="M${x - 7},${y + 9} Q${x},${y + 16} ${x + 7},${y + 9} Q${x},${y + 5} ${x - 7},${y + 9} Z" fill="${C.tongue}"/>`;
      case 'o': return `<ellipse cx="${x}" cy="${y + 7}" rx="6.5" ry="8.5" fill="${C.ink}"/><ellipse cx="${x}" cy="${y + 11}" rx="4" ry="2.8" fill="${C.tongue}"/>`;
      case 'wavy': return `<path d="M${x - 11},${y + 4} Q${x - 6},${y - 1} ${x - 1},${y + 4} Q${x + 4},${y + 9} ${x + 9},${y + 3}" ${st}/>`;
      case 'squiggle': return `<path d="M${x - 9},${y + 4} Q${x - 4.5},${y} ${x},${y + 4} Q${x + 4.5},${y + 8} ${x + 9},${y + 3}" ${st}/>`;
      case 'wobble': return `<path d="M${x - 9},${y + 7} Q${x - 4.5},${y + 1} ${x},${y + 4} Q${x + 4.5},${y + 1} ${x + 9},${y + 7}" ${st}/>`;
      case 'side': return `<path d="M${x - 6},${y + 5} Q${x + 2},${y + 3} ${x + 9},${y}" ${st}/>`;
      case 'dot': return `<ellipse cx="${x}" cy="${y + 4}" rx="3" ry="3.5" fill="${C.ink}"/>`;
      case 'frown': return `<path d="M${x - 10},${y + 11} Q${x},${y + 2} ${x + 10},${y + 11}" ${strokeAttr(3)}/>`;
      default: return '';
    }
  }
  function blush(mood) {
    if (['shocked', 'faint', 'sleepy', 'disappointed'].includes(mood)) return '';
    const op = mood === 'irritated' ? .75 : .5;
    const one = x => `<ellipse cx="${x}" cy="${F.by}" rx="11" ry="6" fill="${C.blush}" opacity="${op}"/>
      <path d="M${x - 5},${F.by + 2} l3,-4 M${x},${F.by + 2} l3,-4 M${x + 5},${F.by + 2} l3,-4" stroke="${C.blushLine}" stroke-width="1.4" stroke-linecap="round" opacity=".55"/>`;
    return one(100 - F.bx) + one(100 + F.bx);
  }

  // ---------- body parts ----------
  const tail = () => `<path d="M130,170 C166,168 172,132 152,126 C140,122 136,136 148,140" stroke="${C.tan}" stroke-width="15" fill="none" stroke-linecap="round"/>`;
  const bodyShape = () => `<ellipse cx="100" cy="154" rx="40" ry="34" fill="${C.coat}"/><ellipse cx="100" cy="154" rx="40" ry="34" fill="${SH}"/>
    <ellipse cx="124" cy="146" rx="14" ry="11" fill="${C.tan}" opacity=".9"/>`;
  const feet = () => `<ellipse cx="80" cy="186" rx="13" ry="7" fill="${C.coat}"/><ellipse cx="120" cy="186" rx="13" ry="7" fill="${C.tan}"/>`;
  function ear(side, rot) {
    const outer = side === 'L' ? C.tan : C.coat, inner = side === 'L' ? C.tanDeep : C.earInner;
    const mirror = side === 'R' ? 'translate(200,0) scale(-1,1) ' : '';
    return `<g transform="${mirror}rotate(${side === 'R' ? rot : rot} 64 56)">
      <path d="${roundedPoly(EAR_OUTER, 7)}" fill="${outer}"/><path d="${roundedPoly(EAR_INNER, 4)}" fill="${inner}"/></g>`;
  }
  const head = () => `<ellipse cx="100" cy="96" rx="60" ry="52" fill="${C.coat}"/>
    <path d="${patchPath()}" fill="${C.tan}"/>
    <ellipse cx="100" cy="96" rx="60" ry="52" fill="${SH}"/>
    <ellipse cx="100" cy="120" rx="28" ry="20" fill="${C.muzzle}"/>`;
  const nose = () => `<ellipse cx="100" cy="109" rx="8.5" ry="6" fill="${C.ink}"/><ellipse cx="97" cy="107" rx="2.5" ry="1.6" fill="#fff" opacity=".7"/>`;
  const collar = () => `<path d="M64,140 Q100,154 136,140" stroke="${C.collar}" stroke-width="8" fill="none" stroke-linecap="round"/>`;
  function arms(pose) {
    const [x, y, r] = pose;
    const e = (cx, rot) => `<ellipse cx="${cx}" cy="${y}" rx="10" ry="16" fill="${C.tanDeep}" transform="rotate(${rot} ${cx} ${y})"/>`;
    return { L: e(x, r), R: e(200 - x, -r) };
  }
  const chinPaw = () => `<ellipse cx="116" cy="140" rx="10" ry="12" fill="${C.tan}" transform="rotate(-20 116 140)"/>`;
  // A payment ticket held crosswise in the mouth (revamp R1, "carry"): the app's ticket stub in
  // miniature, a lemon stub end with a ₹, a dashed tear line, and two notches drawn as coat-coloured
  // bites so no mask is needed.
  const ticket = () => `<g transform="rotate(-8 124 126)">
      <rect x="104" y="117" width="44" height="19" rx="3.5" fill="${C.paper}" stroke="${C.ink}" stroke-width="1.6"/>
      <rect x="135" y="117.8" width="12.2" height="17.4" rx="2.6" fill="${C.lemon}"/>
      <path d="M134,119.5 V133.5" stroke="${C.ink}" stroke-width="1.2" stroke-dasharray="2 2"/>
      <path d="M110,123.5 H128 M110,129.5 H122" ${strokeAttr(1.6)}/>
      ${rupee(141, 126.5, 6, C.ink)}
    </g>`;
  const wagLines = () => `<path d="M170,118 q8,4 8,14 M178,110 q12,6 12,22" stroke="${C.tan}" stroke-width="3" fill="none" stroke-linecap="round" opacity=".6"/>`;

  // ---------- effects ----------
  const sparkle = (x, y, r = 1) => `<path transform="translate(${x} ${y}) scale(${r})" d="M0,-8 l2.4,5.6 5.6,2.4 -5.6,2.4 -2.4,5.6 -2.4,-5.6 -5.6,-2.4 5.6,-2.4z" fill="#fff" stroke="${C.star}" stroke-width="1.2"/>`;
  const star = (x, y, r) => `<path transform="translate(${x} ${y}) scale(${r})" d="M0,-6 L1.8,-1.9 6,-1.6 2.8,1.2 3.7,5.6 0,3.3 -3.7,5.6 -2.8,1.2 -6,-1.6 -1.8,-1.9Z" fill="${C.star}"/>`;
  const zGlyph = (x, y, h) => `<path d="M${x},${y} H${x + h * .8} L${x},${y + h} H${x + h * .8}" ${strokeAttr(h * .2, C.zzz)}/>`;
  // Where payday's coins start (x, y, radius); they fall from here past the pup.
  const PAYDAY_COINS = [[34, 22, 7], [64, 8, 8], [100, 16, 7.5], [136, 6, 8], [166, 22, 7]];
  const heart = (x, y, s = 1) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0,-4 c-4,-6 -12,-2 -8,4 l8,8 8,-8 c4,-6 -4,-10 -8,-4z" fill="${C.blush}"/>`;
  // Every effect piece is wrapped in its own named group (fx_<mood>_<piece>) so it can be animated alone.
  function fx(mood) {
    const p = (id, svg) => `<g id="fx_${mood}_${id}">${svg}</g>`;
    switch (mood) {
      case 'celebrate': return [[22, 40, C.star, 20], [176, 34, '#5BC0A8', -30], [14, 100, C.tongue, 45], [186, 96, '#7C9CF5', 10],
        [40, 12, '#7C9CF5', -15], [160, 10, C.star, 60], [100, 4, '#5BC0A8', 0]]
        .map(([x, y, c, r], i) => p(`c${i}`, `<rect x="${x}" y="${y}" width="10" height="5" rx="1.5" fill="${c}" transform="rotate(${r} ${x} ${y})"/>`)).join('')
        + p('s0', sparkle(184, 146)) + p('s1', sparkle(16, 152, .8));
      case 'happy': return p('s0', sparkle(28, 44, .9)) + p('s1', sparkle(174, 36, 1.1)) + p('heart', heart(166, 76));
      case 'shocked': return p('sweat', `<path d="M176,52 Q185,66 180,73 Q171,77 169,68 Q169,61 176,52 Z" fill="${C.sweat}"/>`)
        + p('bang', `<path d="M18,22 L24,22 L22,46 L20,46 Z" fill="${C.alert}"/><circle cx="21" cy="53" r="3.4" fill="${C.alert}"/>`);
      case 'concerned': return p('sweat', `<path d="M172,60 Q180,72 176,78 Q168,81 166,74 Q166,68 172,60 Z" fill="${C.sweat}"/>`);
      case 'irritated': return [[26, 46, 8], [16, 32, 5.5], [174, 46, 8], [184, 32, 5.5]]
        .map(([x, y, r], i) => p(`puff${i}`, `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${C.steam}" stroke-width="1.5"/>`)).join('')
        + p('anger', `<path d="M142,30 q6,0 6,-6 M156,30 q-6,0 -6,-6 M142,36 q6,0 6,6 M156,36 q-6,0 -6,6" ${strokeAttr(3, C.alert)}/>`);
      case 'thinking': return p('dot0', `<circle cx="150" cy="50" r="4" fill="${C.thought}"/>`) + p('dot1', `<circle cx="160" cy="36" r="6" fill="${C.thought}"/>`)
        + p('bubble', `<ellipse cx="177" cy="17" rx="20" ry="15" fill="${C.thought}"/>${rupee(177, 18, 9, '#B5652F')}`);
      case 'sleepy': return p('z0', zGlyph(148, 26, 18)) + p('z1', zGlyph(168, 14, 12)) + p('z2', zGlyph(182, 6, 8));
      // a little personal rain cloud: the comic beat of disappointment
      case 'disappointed': return p('cloud', `<path d="M62,30 a12,12 0 0 1 20,-9 a15,15 0 0 1 28,2 a11,11 0 0 1 8,19 h-50 a10,10 0 0 1 -6,-12 z" fill="#C9C3D1"/>`)
        + p('drop0', `<path d="M74,48 q3,6 0,8 q-3,-2 0,-8 z" fill="${C.sweat}"/>`) + p('drop1', `<path d="M92,50 q3,6 0,8 q-3,-2 0,-8 z" fill="${C.sweat}"/>`)
        + p('drop2', `<path d="M108,48 q3,6 0,8 q-3,-2 0,-8 z" fill="${C.sweat}"/>`);
      case 'faint': return p('ring', `<ellipse cx="100" cy="22" rx="44" ry="9" fill="none" stroke="${C.star}" stroke-width="1.5" stroke-dasharray="3 5" opacity=".8"/>`)
        + p('star0', star(58, 24, 1.3)) + p('star1', star(100, 14, 1)) + p('star2', star(142, 24, 1.3));
      // not moods (revamp R1): the stamp mark left by the review stamp, and scent wisps while sniffing
      case 'stamp': return p('mark', `<circle cx="160" cy="176" r="14" fill="${C.lemon}" stroke="${C.ink}" stroke-width="2.2"/>
        <circle cx="160" cy="176" r="10" fill="none" stroke="${C.ink}" stroke-width="1" stroke-dasharray="2 2.4"/>
        <path d="M153.5,176.5 L158.5,181 L167,171.5" ${strokeAttr(3)}/>`);
      case 'search': return p('w0', `<path d="M66,180 q-6,-8 0,-15 q6,-7 0,-14" ${strokeAttr(3, C.tan)} opacity=".75"/>`)
        + p('w1', `<path d="M134,180 q6,-8 0,-15 q-6,-7 0,-14" ${strokeAttr(3, C.tan)} opacity=".75"/>`);
      // not a mood: hearts that float up while the pup is being petted
      case 'pet': return p('heart0', heart(132, 40, 1.1)) + p('heart1', heart(62, 30, .8));
      // Rive pack 2 (2026-11-17): one effect per scenario gesture.
      // payday (A3): a shower of ₹ coins that falls past the pup when money comes in
      case 'payday': return PAYDAY_COINS.map(([x, y, r], i) => p(`c${i}`, coin(x, y, r))).join('');
      // tagSpin (A7): two glints on the collar tag as it flips
      case 'tag': return p('shine0', sparkle(116, 146, .9)) + p('shine1', sparkle(84, 164, .6));
      // point (A9): three speed dashes off the pointing paw, down and to the left
      // (they fan out from the paw's tip, about 18,164)
      case 'point': return p('dash', `<path d="M13,153 l-9,-4 M11,164 h-9 M13,175 l-9,4" ${strokeAttr(3, C.ink)} opacity=".7"/>`);
      // highFive (A10): a burst where the raised paw (tip about 170,86) meets the user's
      case 'highfive': return p('burst', `<g>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => {
          const r = a * Math.PI / 180, x0 = 172 + Math.cos(r) * 13, y0 = 72 + Math.sin(r) * 13, x1 = 172 + Math.cos(r) * 22, y1 = 72 + Math.sin(r) * 22;
          return `<path d="M${n1(x0)},${n1(y0)} L${n1(x1)},${n1(y1)}" ${strokeAttr(3, C.star)}/>`; }).join('')}
          ${star(172, 72, 1.2)}</g>`);
      default: return '';
    }
  }

  // ---------- assembled character ----------
  function characterInner(mood) {
    const p = POSE[mood], a = arms(p.arms);
    return `${tail()}${bodyShape()}${feet()}${ear('L', p.ear)}${ear('R', p.ear)}${head()}
      ${blush(mood)}${brows(mood)}${eyes(mood)}${nose()}${mouth(mood)}${collar()}${coin(100, 155, 9)}
      ${a.L}${a.R}${mood === 'thinking' ? chinPaw() : ''}${mood === 'happy' || mood === 'celebrate' ? wagLines() : ''}`;
  }
  function render(mood = 'idle', opts = {}) {
    const { fx: withFx = true, shadow = true, size } = opts;
    const dim = size ? ` width="${size}" height="${size}"` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"${dim}>${SHADE_DEFS}
      ${shadow ? '<ellipse cx="100" cy="191" rx="58" ry="7" fill="#000" opacity=".08"/>' : ''}
      <g transform="${POSE[mood].body}">${characterInner(mood)}</g>${withFx ? fx(mood) : ''}</svg>`;
  }

  // Layered master for Rive: every part is a named group; mood variants are stacked in place
  // with only the idle variant visible. Rive animates ears, arms and body; it swaps faces and
  // effects by opacity.
  function rigMaster() {
    const idle = POSE.idle, a = arms(idle.arms);
    const variant = (prefix, fn, list) => list.map(m => {
      const inner = fn(m); if (!inner) return '';
      return `<g id="${prefix}_${m}" opacity="${m === 'idle' ? 1 : 0}">${inner}</g>`;
    }).join('\n');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="800" height="800">${SHADE_DEFS}
  <ellipse id="shadow" cx="100" cy="191" rx="58" ry="7" fill="#000" opacity=".08"/>
  <g id="pup">
    <g id="tail">${tail()}</g>
    <g id="body">${bodyShape()}</g>
    <g id="feet">${feet()}</g>
    <g id="ear_L">${ear('L', 0)}</g>
    <g id="ear_R">${ear('R', 0)}</g>
    <g id="head">${head()}</g>
    <g id="blush">${blush('idle')}</g>
    <g id="brows">${variant('brows', brows, MOODS)}</g>
    <g id="eyes">${variant('eyes', eyes, MOODS)}</g>
    <g id="nose">${nose()}</g>
    <g id="mouth">${variant('mouth', mouth, MOODS)}</g>
    <g id="prop_ticket" opacity="0">${ticket()}</g>
    <g id="collar">${collar()}</g>
    ${coin(100, 155, 9, 0, 'tag')}
    <g id="arm_L">${a.L}</g>
    <g id="arm_R">${a.R}</g>
    <g id="paw_chin" opacity="0">${chinPaw()}</g>
    <g id="wag_lines" opacity="0">${wagLines()}</g>
  </g>
  <g id="fx">${variant('fx', fx, MOODS.filter(m => m !== 'idle'))}
    <g id="fx_pet" opacity="0">${fx('pet')}</g>
    <g id="fx_stamp" opacity="0">${fx('stamp')}</g>
    <g id="fx_search" opacity="0">${fx('search')}</g>
    <g id="fx_payday" opacity="0">${fx('payday')}</g>
    <g id="fx_tag" opacity="0">${fx('tag')}</g>
    <g id="fx_point" opacity="0">${fx('point')}</g>
    <g id="fx_highfive" opacity="0">${fx('highfive')}</g></g>
</svg>`;
  }

  // Alpha-only status-bar icon as ONE nonzero path: shapes clockwise, holes anticlockwise.
  // This converts 1:1 to an Android VectorDrawable <path android:fillType="nonZero">.
  function iconPath() {
    const earL = roundedPoly(EAR_OUTER, 7);
    const earR = roundedPoly(EAR_OUTER.map(([x, y]) => [200 - x, y]).reverse(), 7);
    const collarCut = 'M58,122 L58,129 Q100,153 142,129 L142,122 Q100,146 58,122 Z';
    return [
      ellipsePath(100, 96, 60, 52, false), earL, earR,
      'M97,138 L103,138 L103,152 L97,152 Z', ellipsePath(100, 160, 12, 12, false),
      ellipsePath(75, 94, 10, 12, true), ellipsePath(125, 94, 10, 12, true), ellipsePath(100, 112, 9, 6.5, true), collarCut,
    ].join(' ');
  }
  function icon(px, fill = '#fff') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="22 14 156 160" width="${px}" height="${px}"><path d="${iconPath()}" fill="${fill}"/></svg>`;
  }

  // Parts for the motion preview, which assembles its own pivot hierarchy (see motion_preview.html).
  const parts = { tail, bodyShape, feet, ear, head, nose, collar, arms, chinPaw, wagLines, ticket, eyes, brows, mouth, blush, fx,
    tag: () => coin(100, 155, 9) };
  const api = { PALETTE, MOODS, POSE, render, rigMaster, icon, iconPath, coin, parts, SHADE_DEFS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Pup = api;
})(typeof window !== 'undefined' ? window : globalThis);
