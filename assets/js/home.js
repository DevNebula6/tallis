/* Tallis home: the book writes itself.
   Everything here runs in the browser. No requests leave the page except the page's own files. */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const wait = (ms) => new Promise((res) => setTimeout(res, reduce.matches ? Math.min(ms, 60) : ms));
  const rupees = (n) => '₹' + Math.round(n).toLocaleString('en-IN');

  // ---------- dates and times, the app's way ----------
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const clock = (d) => `${(d.getHours() % 12) || 12}:${pad(d.getMinutes())}${d.getHours() < 12 ? 'a' : 'p'}`;
  const clockLong = (d) => `${(d.getHours() % 12) || 12}:${pad(d.getMinutes())} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
  const dmy = `${pad(now.getDate())}-${pad(now.getMonth() + 1)}-${String(now.getFullYear()).slice(2)}`;
  const dMonY = `${pad(now.getDate())}-${MONTHS[now.getMonth()]}-${String(now.getFullYear()).slice(2)}`;
  const dateEl = $('#today-date');
  if (dateEl) {
    dateEl.textContent = `${DAYS[now.getDay()]} ${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
    dateEl.setAttribute('datetime', `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
  }

  // ---------- the pups ----------
  const hasPup = !!(window.TallisPup && window.Pup && window.Motion);
  const pups = [];
  function mountPup(sel, mood) {
    const el = $(sel);
    if (!el || !hasPup) return null;
    try {
      const p = window.TallisPup.mount(el, { mood });
      const poke = () => p.poke();
      el.addEventListener('click', poke);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); poke(); } });
      pups.push(p);
      return p;
    } catch (err) { return null; }
  }
  const heroPup = mountPup('#pup-hero', 'happy');
  const bigPup = mountPup('#pup-big', 'thinking');

  let lookQueued = false, px = 0, py = 0;
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    px = e.clientX; py = e.clientY;
    if (lookQueued) return;
    lookQueued = true;
    requestAnimationFrame(() => {
      lookQueued = false;
      for (const p of pups) {
        const r = p.el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > innerHeight + 200) continue;
        p.lookAt((px - (r.left + r.width / 2)) / (r.width * 2.2), (py - (r.top + r.height / 2)) / (r.height * 2.2));
      }
    });
  }, { passive: true });

  function say(el, text, pup, hideAfter) {
    if (!el) return;
    el.textContent = text;
    el.removeAttribute('data-empty');
    if (pup) { pup.talk(true); setTimeout(() => pup.talk(false), Math.min(2600, 500 + text.split(' ').length * 220)); }
    clearTimeout(el._t);
    if (hideAfter) el._t = setTimeout(() => el.setAttribute('data-empty', ''), hideAfter);
  }

  // ---------- the hero demo: an SMS becomes a line in the book ----------
  const rowsEl = $('#rows'), slot = $('#sms-slot'), idle = $('#sms-idle'), totalEl = $('#total'), scopeEl = $('#scope');
  const sendBtn = $('#send'), heroSay = $('#hero-say');
  const live = document.createElement('p');
  live.className = 'sr-only'; live.setAttribute('aria-live', 'polite');
  document.body.appendChild(live);
  const SCOPE = scopeEl ? scopeEl.textContent : '';

  const SMS = {
    zepto: { from: 'VM-ICICIT', parts: ['INR ', { h: '612.00' }, ' spent using ICICI Bank Card ', { h: 'XX9012' }, ` on ${dMonY} on `, { h: 'ZEPTO' }, '. Avl Limit: INR 48,388.00.'],
      payee: 'Zepto', tag: 'Groceries', cls: 'c-groc', acct: 'ICICI card ··9012', amt: 612, kind: 'spend',
      line: 'Filed under Groceries. Written in the book.', mood: 'happy', gesture: 'g_stamp' },
    swiggy: { from: 'AD-HDFCBK', parts: ['Rs.', { h: '349.00' }, ' debited from A/c ', { h: 'XX1234' }, ' to ', { h: 'SWIGGY' }, ` on ${dmy}. UPI Ref 633209874512.`],
      payee: 'Swiggy', tag: 'Food', cls: 'c-food', acct: 'HDFC ··1234', amt: 349, kind: 'spend',
      line: 'Filed under Food. Written in the book.', mood: 'happy', gesture: 'g_stamp' },
    uber: { from: 'AX-HDFCBK', parts: ['Rs.', { h: '184.00' }, ' debited from A/c ', { h: 'XX1234' }, ' to ', { h: 'UBER INDIA' }, ` on ${dmy}. UPI Ref 633281822075.`],
      payee: 'Uber', tag: 'Transport', cls: 'c-move', acct: 'HDFC ··1234', amt: 184, kind: 'spend',
      line: 'Filed under Transport. Written in the book.', mood: 'happy', gesture: 'g_stamp' },
    moved: { from: 'JD-KOTAKB', parts: ['Sent Rs.', { h: '5,000.00' }, ' from Kotak Bank AC ', { h: 'X2048' }, ' to ', { h: 'HDFC Bank A/c XX1234' }, ` on ${dmy}. UPI Ref 412887365120.`],
      payee: 'Kotak → HDFC', tag: 'Transfer', cls: 'c-transfer', acct: 'your own accounts', amt: 5000, kind: 'moved',
      line: 'Same money, different pocket.', mood: 'thinking', gesture: 'g_nod',
      scope: '₹5,000 moved between your own accounts. That isn\'t spending, so the total stays put.' },
    salary: { from: 'VM-HDFCBK', parts: ['Your A/c ', { h: 'XX1234' }, ' is credited with INR ', { h: '85,000.00' }, ` on ${dmy} by NEFT from `, { h: 'ACME TECH PVT LTD' }, ' SALARY.'],
      payee: 'Acme Tech', tag: 'Salary', cls: 'c-salary', acct: 'HDFC ··1234', amt: 85000, kind: 'in',
      line: 'Added to this month.', mood: 'celebrate', gesture: 'g_payday',
      scope: '₹85,000 came in. Money in is counted on its own, never as spending.' },
    chai: { from: 'JD-KOTAKB', parts: ['Sent Rs.', { h: '120.00' }, ' from Kotak Bank AC ', { h: 'X2048' }, ' to ', { h: 'KUMAR TEA STALL' }, ` on ${dmy}. UPI Ref 412900113584.`],
      payee: 'Chai stall', tag: 'Food', cls: 'c-food', acct: 'Kotak ··2048', amt: 120, kind: 'spend',
      line: 'Filed under Food. Written in the book.', mood: 'happy', gesture: 'g_stamp' },
  };
  const CYCLE = ['uber', 'moved', 'salary', 'chai', 'zepto', 'swiggy'];
  let cycleAt = 0, busy = false, spent = 0;

  function tick() { return '<svg aria-hidden="true"><use href="#i-tick"/></svg>'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

  function setTotal() { if (totalEl) totalEl.textContent = rupees(spent); }

  function prepareRows() {
    if (!rowsEl) return;
    $$('.row[data-live]', rowsEl).forEach((r) => r.remove());
    const nowMin = now.getHours() * 60 + now.getMinutes();
    $$('.row', rowsEl).forEach((r, i) => {
      const ago = Number(r.dataset.ago || 0);
      // Earlier entries keep their order, and stay on today's page even just after midnight.
      const m = Math.max(5 + (2 - i) * 7, nowMin - ago);
      const d = new Date(now); d.setHours(Math.floor(m / 60), m % 60, 0, 0);
      const t = $('time', r); if (t) t.textContent = clock(d);
      spent += Number(r.dataset.amt || 0);
    });
    setTotal();
  }

  async function send(key) {
    if (busy || !rowsEl || !slot) return;
    busy = true;
    if (sendBtn) sendBtn.disabled = true;
    const m = SMS[key], at = new Date();
    if (idle) idle.hidden = true;

    const card = document.createElement('div');
    card.className = 'sms arrive';
    card.innerHTML = `<header><svg aria-hidden="true"><use href="#i-sms"/></svg>${esc(m.from)}<span>${clockLong(at)}</span></header><p>${
      m.parts.map((p) => (typeof p === 'string' ? esc(p) : `<span class="hit">${esc(p.h)}</span>`)).join('')}</p>`;
    slot.appendChild(card);
    if (heroPup) heroPup.setMood('thinking');
    await wait(700);

    for (const hit of $$('.hit', card)) { hit.classList.add('lit'); await wait(360); }
    await wait(420);

    card.classList.remove('arrive');
    card.classList.add('file');
    const li = document.createElement('li');
    li.className = `row is-new${m.kind === 'in' ? ' is-in' : ''}${m.kind === 'moved' ? ' is-moved' : ''}`;
    li.innerHTML = `<time>${clock(at)}</time><span class="who"><b>${esc(m.payee)}</b><span class="tag ${m.cls}">${esc(m.tag)}</span><span class="acct">${esc(m.acct)}</span></span><span class="amt">${m.kind === 'in' ? '+' : ''}${rupees(m.amt)}</span><span class="stamp${m.kind === 'moved' ? ' is-moved' : ''}">${tick()}</span>`;
    rowsEl.prepend(li);
    const rows = $$('.row', rowsEl);
    if (rows.length > 6) rows.slice(6).forEach((r) => r.remove());

    if (m.kind === 'spend') spent += m.amt;
    setTotal();
    if (scopeEl) scopeEl.textContent = m.scope || SCOPE;
    if (heroPup) { heroPup.setMood(m.mood); heroPup.gesture(m.gesture); }
    say(heroSay, m.line, heroPup, 4200);
    live.textContent = `Written down: ${m.payee}, ${m.kind === 'in' ? 'received ' : ''}${rupees(m.amt)}, ${m.tag}. ${m.line}`;

    await wait(520);
    card.remove();
    if (idle) idle.hidden = false;
    await wait(900);
    if (heroPup && m.mood !== 'happy') heroPup.setMood('happy');
    busy = false;
    if (sendBtn) sendBtn.disabled = false;
  }

  if (rowsEl && slot) {
    prepareRows();
    if (sendBtn) {
      sendBtn.hidden = false;
      sendBtn.addEventListener('click', () => { send(CYCLE[cycleAt % CYCLE.length]); cycleAt++; });
    }
    (async () => {
      await wait(500);
      if (heroPup) heroPup.gesture('g_wave');
      say(heroSay, 'Hi! I\'m your money pup. I read your bank SMS on this phone so you don\'t have to type every spend.', heroPup, 3800);
      await wait(2600);
      await send('zepto');
      await wait(900);
      await send('swiggy');
    })();
  }

  // ---------- ink in as the page reaches it ----------
  const inkers = $$('.ink-in, .stamp-in');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.2 });
    inkers.forEach((el) => io.observe(el));
  } else inkers.forEach((el) => el.classList.add('is-in'));

  // ---------- the phone that follows the entries ----------
  const feats = $$('#feats .feat'), railA = $('#rail-a'), railB = $('#rail-b'), railCap = $('#rail-cap');
  const railVisible = () => railA && getComputedStyle(railA.closest('.phone-rail')).display !== 'none';
  let shown = railA ? railA.getAttribute('src') : '';
  function show(feat) {
    feats.forEach((f) => f.classList.toggle('is-on', f === feat));
    const src = feat.dataset.shot;
    if (railCap) railCap.textContent = feat.dataset.cap || '';
    if (!railVisible() || src === shown) return;
    shown = src;
    railB.onload = () => {
      railB.classList.add('on');
      setTimeout(() => { railA.src = src; railB.classList.remove('on'); }, reduce.matches ? 0 : 380);
    };
    railB.src = src;
    const i = feats.indexOf(feat), next = feats[i + 1];
    if (next) { const pre = new Image(); pre.src = next.dataset.shot; }
  }
  if (feats.length && 'IntersectionObserver' in window) {
    const fo = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) show(e.target);
    }, { rootMargin: '-42% 0px -48% 0px' });
    feats.forEach((f) => fo.observe(f));
  }

  // ---------- the film and its chapters ----------
  const film = $('#film-video'), frame = $('#film-frame'), chapters = $$('#chapters button');
  if (film) {
    if (matchMedia('(max-width: 720px)').matches) {
      film.poster = 'media/tallis-film-9x16.webp';
      $('source', film).src = 'media/tallis-film-9x16.mp4';
      film.setAttribute('width', '720'); film.setAttribute('height', '1280');
      if (frame) frame.classList.add('tall');
    }
    let userPaused = false;
    film.addEventListener('pause', () => { if (!film._auto) userPaused = true; film._auto = false; });
    const seek = (t) => {
      const go = () => { film.currentTime = t; film.play().catch(() => {}); };
      if (film.readyState >= 1) go(); else { film.preload = 'auto'; film.addEventListener('loadedmetadata', go, { once: true }); film.load(); }
    };
    chapters.forEach((b) => b.addEventListener('click', () => { userPaused = false; seek(Number(b.dataset.t)); }));
    film.addEventListener('timeupdate', () => {
      let cur = null;
      for (const b of chapters) if (film.currentTime + 0.05 >= Number(b.dataset.t)) cur = b;
      chapters.forEach((b) => b.setAttribute('aria-current', b === cur ? 'true' : 'false'));
    });
    if ('IntersectionObserver' in window && !reduce.matches) {
      new IntersectionObserver((es) => {
        const e = es[0];
        if (e.isIntersecting && e.intersectionRatio > 0.55 && !userPaused) {
          if (film.paused) { film.preload = 'auto'; film.play().catch(() => {}); }
        } else if (!e.isIntersecting && !film.paused) { film._auto = true; film.pause(); }
      }, { threshold: [0, 0.55] }).observe(film);
    }
  }
  const builderFilm = $('#builder-video');
  if (builderFilm && 'IntersectionObserver' in window) {
    new IntersectionObserver((es) => { if (!es[0].isIntersecting && !builderFilm.paused) builderFilm.pause(); }).observe(builderFilm);
  }

  // ---------- the pup with opinions ----------
  const LINES = {
    swiggy: { n: ['Your 4th payment to Swiggy this month.', 'thinking'], r: ['Your 4th Swiggy this month. They must know your name by now.', 'thinking', 'g_point'] },
    category: { n: ['Food went over its budget. Shall we adjust it?', 'concerned'], r: ['Food went over its budget. I\'m not angry. I\'m writing it down.', 'disappointed', 'g_shake'] },
    month: { n: ['₹1,200 past the monthly budget. Let\'s slow down.', 'concerned', 'g_shake'], r: ['₹1,200 past the monthly budget. I\'m hiding the wallet.', 'disappointed', 'g_shake'] },
    clean: { n: ['Nothing written on today\'s page yet.', 'happy', 'g_wave'], r: ['Clean page today. Suspicious. But nice.', 'happy', 'g_wave'] },
    moved: { n: ['Same money, different pocket.', 'thinking'], r: ['Same money, different pocket.', 'thinking'] },
    onbudget: { n: ['On budget to the last page. Proud of us.', 'celebrate', 'g_highFive'], r: ['On budget to the last page. Proud of us.', 'celebrate', 'g_highFive'] },
  };
  const moodBtns = $$('#moods button'), roast = $('#roast'), bigSay = $('#big-say');
  let lineKey = 'swiggy';
  function speak() {
    const on = roast && roast.getAttribute('aria-checked') === 'true';
    const [text, mood, gesture] = LINES[lineKey][on ? 'r' : 'n'];
    say(bigSay, text, bigPup, 0);
    if (bigPup) { bigPup.setMood(mood); if (gesture) bigPup.gesture(gesture); }
  }
  moodBtns.forEach((b) => b.addEventListener('click', () => {
    lineKey = b.dataset.line;
    moodBtns.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    speak();
  }));
  if (roast) roast.addEventListener('click', () => {
    roast.setAttribute('aria-checked', String(roast.getAttribute('aria-checked') !== 'true'));
    speak();
  });
  const pupSection = $('#pup');
  if (bigPup && pupSection && 'IntersectionObserver' in window) {
    const po = new IntersectionObserver((es) => {
      if (es[0].isIntersecting) { bigPup.gesture('g_wave'); po.disconnect(); }
    }, { threshold: 0.4 });
    po.observe(pupSection);
  }

  // ---------- the bookmark ribbon ----------
  const ribbon = $('#ribbon');
  const anchors = [$('#hero-cta'), $('.cover .cta')].filter(Boolean);
  if (ribbon && anchors.length) {
    ribbon.hidden = false;
    let on = null, queued = false;
    const update = () => {
      queued = false;
      const heroGone = anchors[0].getBoundingClientRect().bottom < 0;
      const coverIn = anchors[1] ? anchors[1].getBoundingClientRect().top < innerHeight : false;
      const next = heroGone && !coverIn;
      if (next === on) return;
      on = next;
      ribbon.classList.toggle('show', on);
      ribbon.tabIndex = on ? 0 : -1;
      ribbon.setAttribute('aria-hidden', String(!on));
    };
    addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(update); } }, { passive: true });
    update();
  }
})();
