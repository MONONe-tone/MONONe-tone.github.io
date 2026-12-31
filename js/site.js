(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const small = matchMedia('(max-width:820px)');
  const mouse = matchMedia('(hover:hover) and (pointer:fine)');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  let still = store.get('still') ? store.get('still') === '1' : reduced.matches;

  // 그리드가 쓰는 폭. 스크롤바를 뺀 값이라 100vw 보다 정확하다
  const fit = () => root.style.setProperty('--w', `${root.clientWidth}px`);
  fit();

  const play = v => {
    if (!v) return;
    if (still) { v.removeAttribute('autoplay'); v.pause(); return; }
    if (!v.getAttribute('src') && v.dataset.src) v.src = v.dataset.large && !small.matches && v.clientWidth * devicePixelRatio > 1300 ? v.dataset.large : v.dataset.src;
    v.play().catch(() => {});
  };
  // 멀리 지나간 영상은 메모리에서 내린다. 다시 가까워지면 play 가 새로 불러온다
  const unload = v => { if (!v || !v.getAttribute('src')) return; v.pause(); v.classList.remove('live'); v.removeAttribute('src'); v.load(); };
  const FAR = '250% 0px';
  // 첫 화면이 열리는 동안에는 아래쪽 영상을 불러오지 않는다. 스크롤을 시작하거나 다 열리면 부른다
  const calm = f => { if (scrollY > 10) return f(); let done = false; const go = () => { if (!done) { done = true; removeEventListener('scroll', go); f(); } }; addEventListener('scroll', go, { passive: true }); setTimeout(go, 3000); };
  // 요소가 화면에 들어오고 나갈 때만 알려 준다
  const watch = (els, fn, margin = '0px') => {
    const io = new IntersectionObserver(l => l.forEach(x => fn(x.isIntersecting, x.target)), { rootMargin: margin });
    els.forEach(x => io.observe(x));
  };

  /* 인식 박스. 화면에 하나뿐이다. 목표(aim)만 바꾸면 스프링이 지금 속도를 이어받아 따라간다.
     자리는 문서 좌표라서 스크롤할 때는 계산 없이 글, 그림과 함께 움직인다 */
  const box = $('.box'), tag = $('b', box);
  let goal = null, at = null, vel = [0, 0, 0, 0], last = 0, raf = 0;
  let host = document.body;
  const page = r => { const h = host.getBoundingClientRect(); return [r.left - h.left, r.top - h.top, r.width, r.height]; };
  const move = to => { // 멈춰 있는 장면에서는 박스도 그 장면 안에 있어야 스크롤에 흔들리지 않는다
    if (host === to) return;
    const a = host.getBoundingClientRect(), b = to.getBoundingClientRect(); host = to; to.append(box);
    if (at) { at[0] += a.left - b.left; at[1] += a.top - b.top; put(); }
  };
  const put = () => {
    box.style.transform = `translate(${at[0]}px,${at[1]}px)`;
    box.style.width = `${Math.max(at[2], 1)}px`;
    box.style.height = `${Math.max(at[3], 1)}px`;
  };
  const tick = now => {
    raf = 0;
    if (!goal) return;
    const to = goal.where();
    if (!to) return;
    const dt = Math.min((now - (last || now)) / 1000, .034); last = now;
    if (!at || still || goal.hard || at.some(Number.isNaN)) { at = [...to]; vel = [0, 0, 0, 0]; } else {
      const OMEGA = goal.k || 11, k = Math.exp(-OMEGA * dt);
      for (let i = 0; i < 4; i++) { const d = at[i] - to[i], c = vel[i] + OMEGA * d; at[i] = to[i] + (d + c * dt) * k; vel[i] = (vel[i] - OMEGA * c * dt) * k; }
    }
    put();
    const off = at.reduce((m, v, i) => Math.max(m, Math.abs(v - to[i])), 0) + vel.reduce((m, v) => Math.max(m, Math.abs(v)), 0) / 60;
    if (goal.moving || off > .15) wake(); else last = 0;
  };
  const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };
  const aim = (g, name) => {
    move(g.host || document.body); goal = g; box.classList.add('on');
    if (tag.textContent !== name) tag.textContent = name;
    const to = g.where();
    if (to) { // 이름표가 화면 밖으로 나가지 않게 자리를 바꾼다
      box.classList.toggle('end', to[0] + host.getBoundingClientRect().left + tag.offsetWidth > root.clientWidth - 4);
      box.classList.toggle('low', !!g.low); box.classList.toggle('under', !!g.under);
    }
    wake();
  };
  const spot = el => page(el.getBoundingClientRect());
  // 재생 중인 영상 속 대상을 따라가는 자리. d.b 는 인식 모델이 초당 6번 찾은 결과다
  const trace = (el, d, v) => () => {
    if (!d || !d.b) return spot(el);
    const q = d.b, t = v && v.readyState > 1 ? (v.currentTime * 6) % q.length : 0, a = q[t | 0], b = q[Math.min((t | 0) + 1, q.length - 1)];
    if (!a) return spot(el);
    return part(el, !b || Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > .25 ? a : a.map((x, i) => x + (b[i] - x) * (t % 1)));
  };
  // cubic-bezier(.32,.72,0,1). 영상을 여는 박스와 창이 같은 값으로 움직이게 직접 계산한다
  const glide = x => { if (x >= 1) return 1; let lo = 0, hi = 1, m = .5; for (let i = 0; i < 16; i++) { m = (lo + hi) / 2; (3 * (1 - m) * (1 - m) * m * .32 + m * m * m) < x ? lo = m : hi = m; } return 3 * (1 - m) * (1 - m) * m * .72 + 3 * (1 - m) * m * m + m * m * m; };
  const part = (el, b) => { const r = page(el.getBoundingClientRect()); return [r[0] + b[0] * r[2], r[1] + b[1] * r[3], b[2] * r[2], b[3] * r[3]]; };
  addEventListener('resize', () => { fit(); refit.forEach(f => f()); last = 0; wake(); });
  const refit = [];

  // 지금 박스를 쥐고 있는 곳. 화면 가운데에 온 구역이 가져간다
  let zone = null, timer = 0;
  const later = (f, ms) => { clearTimeout(timer); timer = setTimeout(f, ms); };
  const take = z => { if (zone === z) return; zone && zone.leave && zone.leave(); zone = z; clearTimeout(timer); z.enter(); };
  const zones = new Map();
  const middle = (el, z) => zones.set(el, z);

  const stills = [];  // '움직임 끄기'를 누르면 다시 맞출 일들
  const btn = $('.still');
  const label = () => { $('span', btn).textContent = still ? '움직임 켜기' : '움직임 끄기'; btn.classList.toggle('off', still); root.classList.toggle('quiet', still); };
  btn.addEventListener('click', () => { still = !still; store.set('still', still ? '1' : '0'); label(); pinned(); stills.forEach(f => f()); if (zone) { const z = zone; zone = null; take(z); } });
  label();
  // 아래의 대표작 전환이 채운다: 켜고 끄기, 화면 크기가 바뀌었을 때, 위쪽 바의 색
  let pinned = () => {}, turned = () => {}, shadeOf = () => null;

  // 상단 바는 바로 아래 바탕과 같은 색이 된다. 바탕이 바뀌는 곳을 위에서부터 적어 두고 스크롤 위치의 색을 고른다
  const bar = $('.top'), index = $('.index');
  let bands = [], tone = null, shade = '';
  const measure = () => {
    const u = root.clientWidth / 100, gap = (small.matches ? 18 : 9) * u, css = getComputedStyle(root), paper = css.getPropertyValue('--paper').trim(), ink = css.getPropertyValue('--ink').trim(), top = el => el.getBoundingClientRect().top + scrollY;
    let was = paper, wasInk = ink; bands = [];
    $$('.plate').forEach(p => { const [bg, end, i] = p.dataset.tone.split(' '), y = top(p); bands.push([y - gap, y, was, bg, wasInk, i], [y, y + p.offsetHeight, bg, end, i, i]); was = end; wasInk = i; });
    if (index) { const y = top(index); bands.push([y, y + gap, was, 0, wasInk, 0], [y + gap, y + index.offsetHeight, 0, 0, 0, 0]); }
    const n = $('.next'); if (n) { const y = top(n), [bg, i] = n.dataset.tone.split(' '), end = css.getPropertyValue('--end').trim(), h = Math.min(960, document.body.offsetHeight * .6); bands = [[0, h, paper, end, ink, ink], [h, y, end, end, ink, ink], [y, y + n.offsetHeight * .38, end, bg, ink, i], [y + n.offsetHeight * .38, 1e9, bg, bg, i, i]]; }
    paint();
  };
  const paint = () => {
    const set = shadeOf(); if (set) { if (set.join() === shade) return; shade = set.join(); bar.classList.remove('ease'); bar.style.setProperty('--tb', set[0]); bar.style.setProperty('--ti', set[1]); return; }
    const y = scrollY + bar.offsetHeight, b = bands.find(x => y >= x[0] && y < x[1]), here = tone || ['', ''];
    let c = '', i = '';
    if (b) { const k = (y - b[0]) / (b[1] - b[0]), A = b[2] || here[0] || 'var(--paper)', B = b[3] || here[0] || 'var(--paper)'; c = A === B ? A : `color-mix(in oklab,${A},${B} ${Math.round(k * 100)}%)`; i = k < .5 ? b[4] || here[1] : b[5] || here[1]; }
    if (c + i === shade) return; shade = c + i;
    bar.classList.toggle('ease', !!b && !b[2] && !b[3]);
    bar.style.setProperty('--tb', c || 'var(--paper)'); bar.style.setProperty('--ti', i || 'var(--ink)');
  };
  let ask = 0;
  addEventListener('scroll', () => { if (!ask) ask = requestAnimationFrame(() => { ask = 0; paint(); }); }, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(() => { measure(); turned(); }).observe(document.body); else refit.push(measure);

  /* 첫 화면: 박스가 소개 문장의 낱말을 하나씩 짚고, 짚은 낱말이 그 분야의 대표작 창으로 열린다. 다 열리면 창을 돌며 대표작 9개를 번갈아 보여 준다.
     낱말을 가리키면 그 분야의 창만 남고, 빈 곳을 드래그하면(휴대폰은 누르면) 다음 대표작이 그 자리에 열리고, 창은 끌어서 옮길 수 있다 */
  let landing = null;
  const start = $('.start');
  if (start) {
    const first = start.parentElement, FILM = JSON.parse($('#films').textContent), hand = small.matches, name = $('h1', start), words = new Map($$('.word').map(b => [b.dataset.k, b]));
    const own = (el, k, works) => ({ el, img: $('img', el), k, works, n: 0, v: null, open: false, x: 0, y: 0 });
    const wins = $$('.win').map(el => own(el, el.dataset.k, el.dataset.works.split(' '))), mine = [];
    const all = () => [...wins, ...mine];
    let seen = true, intro = !still, held = false, hold = '', front = 10, k = -1, order = Object.keys(FILM), nth = 0;
    const slug = w => w.works[w.n], title = w => FILM[slug(w)][0];
    // 창의 영상을 지금 작품으로 맞춘다. 새 영상이 나오기 시작할 때까지 앞 장면이 남아 있어서 빈 창이 보이지 않는다
    const film = w => {
      const s = slug(w), F = FILM[s];
      w.el.href = `work/${s}.html`; w.el.setAttribute('aria-label', F[0]);
      if (still) { $$('video', w.el).forEach(v => v.remove()); w.v = null; $$('source', w.el).forEach(x => x.remove()); w.img.src = F[hand ? 4 : 3]; return; }
      if (!seen || !w.open) { if (w.v) w.v.pause(); return; }
      if (w.v && w.v.dataset.s === s) { w.v.play().catch(() => {}); return; }
      const v = document.createElement('video');
      v.muted = v.loop = v.playsInline = true; v.preload = 'auto'; v.tabIndex = -1; v.dataset.s = s; v.src = F[hand ? 2 : 1];
      v.addEventListener('playing', () => { if (w.v !== v) return; v.classList.add('live'); $$('video', w.el).forEach(o => { if (o !== v) o.remove(); }); }, { once: true });
      w.el.append(v); w.v = v; v.play().catch(() => {});
    };
    const look = w => aim({ host: first, where: () => spot(w.el), moving: w.drag }, title(w));
    // 박스가 from 에서 창까지 날아가며 커지고, 박스가 덮은 만큼 창이 열린다
    const fly = (w, from, ms, done) => {
      const t0 = performance.now(); let end = false;
      w.el.classList.remove('pre');
      aim({ host: first, hard: true, moving: true, where: () => {
        const p = still ? 1 : glide((performance.now() - t0) / ms), b = spot(w.el), a = from(), r = b.map((v, i) => a[i] + (v - a[i]) * p);
        w.el.style.clipPath = p >= 1 ? '' : `inset(${Math.max(0, r[1] - b[1])}px ${Math.max(0, b[0] + b[2] - r[0] - r[2])}px ${Math.max(0, b[1] + b[3] - r[1] - r[3])}px ${Math.max(0, r[0] - b[0])}px)`;
        if (p >= 1 && !end) { end = true; setTimeout(() => { w.open = true; film(w); look(w); done && done(); }, 0); }
        return r;
      } }, title(w));
    };
    const word = w => () => { const r = spot(words.get(w.k)), h = r[3]; return [r[0] - h * .06, r[1] - h * .02, r[2] + h * .1, h * 1.04]; };
    const turn = []; for (let n = 0; n < 3; n++) wins.forEach(w => { if (n < w.works.length) turn.push([w, n]); });
    const step = () => { if (held || still || hold || intro) return; k = (k + 1) % turn.length; const [w, n] = turn[k]; w.n = n; film(w); look(w); later(step, 2300); };
    const openAll = () => { intro = false; wins.forEach(w => { w.el.classList.remove('pre'); w.el.style.clipPath = ''; w.open = true; film(w); }); };
    // 낱말 순서대로 하나씩 연다
    const line = [...words.keys()].map(q => wins.find(w => w.k === q));
    const run = i => {
      if (!intro) return;
      if (i >= line.length) { intro = false; k = 0; later(step, 1500); return; }
      aim({ host: first, where: word(line[i]), k: 19 }, '');
      later(() => { if (intro) fly(line[i], word(line[i]), 560, () => run(i + 1)); }, i ? 250 : 420);
    };
    const face = { where: () => { const r = spot(name), h = parseFloat(getComputedStyle(name).fontSize), y = r[1] + r[3] / 2; return [r[0] - h * .1, y - h * .56, r[2] + h * .16, h * 1.12]; } };
    const me = { enter: () => { if (intro) { aim({ host: first, ...face }, 'HUMAN'); later(() => run(0), 950); } else { if (still) { openAll(); aim({ host: first, ...face }, 'HUMAN'); } else later(step, 500); } }, leave: () => { if (intro) openAll(); } };
    middle(start, me);
    watch([start], on => { seen = on; all().forEach(film); });
    watch([start], on => { if (!on) all().forEach(w => { $$('video', w.el).forEach(v => { unload(v); v.remove(); }); w.v = null; }); }, FAR);
    stills.push(() => { if (still) openAll(); else all().forEach(film); });

    // 낱말: 그 분야의 창만 남긴다
    const pick = q => {
      if (intro) openAll();
      take(me); clearTimeout(timer);
      words.forEach((b, key) => b.setAttribute('aria-pressed', key === q));
      all().forEach(w => { w.el.classList.add('move'); w.el.classList.toggle('shut', !!q && w.k !== q); });
      if (!q) { later(step, 900); return; }
      const w = wins.find(o => o.k === q); w.el.style.zIndex = ++front;
      const next = first => { if (!first && w.works.length > 1) { w.n = (w.n + 1) % w.works.length; film(w); } look(w); if (!still) later(next, 2000); };
      next(true);
    };
    words.forEach((b, q) => {
      b.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse') { held = true; pick(q); } });
      b.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') { held = false; pick(hold); } });
      b.addEventListener('click', () => { hold = hold === q ? '' : q; pick(hold); });
    });

    // 창: 가리키면 박스가 붙고, 끌면 옮겨진다
    const wire = w => {
      const el = w.el;
      el.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse' && !intro && !drawing) { held = true; take(me); clearTimeout(timer); look(w); } });
      el.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse' && !w.drag && !drawing) { held = false; later(step, 1200); } });
      el.addEventListener('focus', () => { if (!intro) look(w); });
      el.addEventListener('dragstart', ev => ev.preventDefault());
      el.addEventListener('pointerdown', ev => {
        if (ev.pointerType !== 'mouse' || ev.button) return;
        if (intro) openAll();
        w.moved = false; el.style.zIndex = ++front; el.setPointerCapture(ev.pointerId);
        const sx = ev.clientX - w.x, sy = ev.clientY - w.y, x0 = ev.clientX, y0 = ev.clientY; let vx = 0, vy = 0, px = x0, py = y0, pt = ev.timeStamp;
        const move = e => {
          if (!w.drag && Math.hypot(e.clientX - x0, e.clientY - y0) < 5) return;
          if (!w.drag) { w.drag = w.moved = held = true; clearTimeout(timer); el.classList.remove('glide'); el.classList.add('held'); look(w); }
          const dt = Math.max(e.timeStamp - pt, 1); vx = vx * .6 + (e.clientX - px) / dt * .4; vy = vy * .6 + (e.clientY - py) / dt * .4; px = e.clientX; py = e.clientY; pt = e.timeStamp;
          w.x = e.clientX - sx; w.y = e.clientY - sy; el.style.translate = `${w.x}px ${w.y}px`;
        };
        const up = e => {
          el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
          if (!w.drag) return;
          el.classList.remove('held');
          if (!still) { // 놓은 속도만큼 조금 더 미끄러지고, 첫 화면 밖으로는 나가지 않는다
            const o = start.getBoundingClientRect(), r = el.getBoundingClientRect(), slow = e.timeStamp - pt > 80 ? 0 : 150;
            const cx = Math.min(Math.max(r.left + r.width / 2 + vx * slow, o.left), o.right), cy = Math.min(Math.max(r.top + r.height / 2 + vy * slow, o.top), o.bottom);
            w.x += cx - r.left - r.width / 2; w.y += cy - r.top - r.height / 2; el.classList.add('glide'); el.style.translate = `${w.x}px ${w.y}px`;
          }
          setTimeout(() => { w.drag = false; look(w); }, 620);
        };
        el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
      });
      el.addEventListener('click', ev => { if (w.moved) { ev.preventDefault(); w.moved = false; } });
    };
    let drawing = false, kind = '';
    wins.forEach(wire);

    // 빈 곳: 드래그한 만큼 창이 생기고 다음 대표작이 나온다. 직접 만든 창은 네 개까지 남는다
    const add = () => {
      if (hold) { hold = ''; pick(''); clearTimeout(timer); }
      const now = new Set(all().map(slug)); let s; for (let i = 0; i < order.length; i++) { s = order[nth++ % order.length]; if (!now.has(s)) break; }
      const el = document.createElement('a'), im = document.createElement('img');
      el.className = 'win mine'; el.draggable = false; im.alt = ''; im.draggable = false; im.src = FILM[s][hand ? 4 : 3]; el.append(im); el.style.zIndex = ++front;
      const w = own(el, '', [s]); start.append(el); mine.push(w); wire(w); film(w);
      if (mine.length > 4) { const o = mine.shift(); o.el.classList.add('move', 'shut'); setTimeout(() => o.el.remove(), 600); }
      return w;
    };
    const lay = (w, l, t, a, b) => { const o = start.getBoundingClientRect(); [['--l', l / o.width], ['--t', t / o.height], ['--w2', a / o.width], ['--h2', b / o.height]].forEach(([n, v]) => w.el.style.setProperty(n, `${v * 100}%`)); };
    const drop = (x, y) => { // 누른 자리를 가운데로 해서 연다
      const o = start.getBoundingClientRect(), a = o.width * (hand ? .56 : .26), b = a * .625, w = add(), px = x, py = y;
      lay(w, Math.min(Math.max(x - a / 2, 0), o.width - a), Math.min(Math.max(y - b / 2, 0), o.height - b), a, b);
      fly(w, () => [px, py, 0, 0], 620, () => { held = false; later(step, 3200); });
    };
    start.addEventListener('pointerdown', ev => {
      kind = ev.pointerType;
      if (kind !== 'mouse' || ev.button || ev.target.closest('a,button')) return;
      ev.preventDefault();
      if (intro) openAll();
      take(me); clearTimeout(timer); held = drawing = true;
      const o = start.getBoundingClientRect(), at0 = e => [Math.min(Math.max(e.clientX - o.left, 0), o.width), Math.min(Math.max(e.clientY - o.top, 0), o.height)], [x0, y0] = at0(ev); let w = null;
      const move = e => {
        const [x, y] = at0(e);
        if (!w && Math.hypot(x - x0, y - y0) < 8) return;
        if (!w) { w = add(); w.open = true; film(w); aim({ host: first, hard: true, moving: true, where: () => spot(w.el) }, title(w)); }
        lay(w, Math.min(x, x0), Math.min(y, y0), Math.abs(x - x0), Math.abs(y - y0));
      };
      const up = e => {
        removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
        drawing = false;
        const [x, y] = at0(e);
        if (!w) return drop(x0, y0);
        if (Math.abs(x - x0) < 90 || Math.abs(y - y0) < 60) { const a = Math.max(Math.abs(x - x0), 200), b = Math.max(Math.abs(y - y0), 130); lay(w, Math.min(Math.min(x, x0), o.width - a), Math.min(Math.min(y, y0), o.height - b), a, b); }
        look(w); held = false; later(step, 3200);
      };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    });
    landing = { wins, openAll: () => { if (intro) openAll(); } };
    start.addEventListener('click', ev => {
      if (kind === 'mouse' || !ev.clientX || ev.target.closest('a,button')) return;
      if (intro) openAll();
      take(me); clearTimeout(timer); held = true;
      const o = start.getBoundingClientRect(); drop(ev.clientX - o.left, ev.clientY - o.top);
    });
  }

  /* 대표작: 박스가 영상 속 대상을 따라간다. 자리는 실제 인식 모델이 초당 8번 찾은 결과(src/see.json)다.
     영상을 가리키면 박스가 영상 전체로 넓어지고, 누르면 작품으로 들어간다 */
  const SEEN = $('#see') ? JSON.parse($('#see').textContent) : {}, SEE = SEEN.clip || {}, TILE = SEEN.tile || {};
  $$('.plate').forEach(el => {
    const see = $('.see', el), v = $('video', see), img = $('img', see), seq = SEE[el.dataset.k] || [];
    const W = +img.getAttribute('width'), H = +img.getAttribute('height');
    let on = false, k = 0, over = false, lost = false;
    // 영상과 화면의 비율이 다르면(object-fit: cover) 잘린 만큼 맞춘다
    const map = b => { const r = page(see.getBoundingClientRect()), s = Math.max(r[2] / W, r[3] / H), w = W * s, h = H * s; return [r[0] + (r[2] - w) / 2 + b[0] * w, r[1] + (r[3] - h) / 2 + b[1] * h, b[2] * w, b[3] * h]; };
    const has = i => { const q = seq[i].b; return !v || !!q[(v.currentTime * 8 | 0) % q.length]; };
    const where = () => {
      const all = page(see.getBoundingClientRect());
      if (over || !seq.length) return all;
      const q = seq[k % seq.length].b, t = v ? (v.currentTime * 8) % q.length : 0, a = q[t | 0], b = q[Math.min((t | 0) + 1, q.length - 1)];
      if (!a) { if (!lost) { lost = true; setTimeout(() => { lost = false; if (zone === me && !over) { const n = seq.findIndex((_, i) => has(i)); if (n >= 0) { k = n; look(); } } }, 0); } return at || all; }
      const m = !b || Math.abs(a[0] - b[0]) + Math.abs(a[2] - b[2]) > .2 ? a : a.map((x, i) => x + (b[i] - x) * (t % 1)), p = map(m);
      // 화면에 보이는 부분 안에 머문다
      const x = Math.max(p[0], all[0]), y = Math.max(p[1], all[1]);
      return [x, y, Math.min(p[0] + p[2], all[0] + all[2]) - x, Math.min(p[1] + p[3], all[1] + all[3]) - y];
    };
    const look = () => { const q = seq[k % seq.length]; aim({ host: el, where, moving: !still, low: over }, over || !q ? '작품 보기' : `${q.n} ${q.s}`); };
    const step = () => { if (over || still) return; for (let n = 0; n < seq.length; n++) { k = (k + 1) % seq.length; if (has(k)) break; } look(); later(step, 2300); };
    const me = { enter: () => { k = Math.max(0, seq.findIndex((_, i) => has(i))); look(); later(step, 2300); } };
    middle(el, me);
    if (v) {
      v.addEventListener('playing', () => see.classList.add('live'));
      calm(() => watch([see], x => { on = x; if (x) play(v); else v.pause(); }, '15% 0px'));
      watch([see], x => { if (!x) { unload(v); see.classList.remove('live'); } }, FAR);
      stills.push(() => { if (on) play(v); });
    }
    see.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse') { over = true; take(me); clearTimeout(timer); look(); } });
    see.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') { over = false; if (zone === me) { look(); later(step, 1500); } } });
  });

  // 대표작의 질감은 화면에 보일 때만 움직이고, 오려 낸 대상은 가리키는 쪽을 조금 따라온다
  watch($$('.plate'), (on, el) => el.classList.toggle('on', on));
  if (mouse.matches) {
    let pm = 0;
    $$('.plate').forEach(el => el.addEventListener('pointermove', ev => { if (pm || still) return; pm = requestAnimationFrame(() => { pm = 0; el.style.setProperty('--px', (ev.clientX / innerWidth * 2 - 1).toFixed(3)); el.style.setProperty('--py', (ev.clientY / innerHeight * 2 - 1).toFixed(3)); }); }, { passive: true }));
  }

  /* 대표작 전환. 화면은 제자리에 있고, 스크롤한 만큼 앞 작품의 조각이 물러나고 다음 작품의 조각이 들어온다.
     움직임은 그 작품에 나오는 것에서 가져왔다. 값은 제자리에서 떨어진 정도이고, x 는 화면 폭, y 는 화면 높이의 1%다.
     at 은 전환 가운데 언제 움직이는지, from 은 어느 조각의 자리에서 나오는지, s 는 크기, r 은 각도, o 는 투명도, arc 는 뛰어오르는 높이다 */
  const TURN = {
    // 첫 화면의 창이 커져서 텔레비전이 된다. 나갈 때는 브라운관이 꺼진다
    robot: { bg: ['fade', .12, .6], in: { film: { win: 1, at: [0, .8] }, '10': { y: 16, o: 0, at: [.5, .9] }, '04': { x: 14, o: 0, at: [.62, 1] }, title: { x: -4, o: 0, at: [.5, .85] } }, out: { film: { crt: 1, at: [0, .4] } } },
    // 장면이 아래에서 차례로 일어선다. 나갈 때는 다시 앉는다
    bear: { bg: ['up', .16, .72], in: { film: { y: 88, at: [.2, .84] }, '01': { y: 96, at: [.32, .92] }, '17': { y: 74, at: [.44, 1] }, title: { y: 9, o: 0, at: [.55, .9] } }, out: { film: { y: 110, at: [.03, .44] }, '01': { y: 110, at: [0, .4] }, '17': { y: 110, at: [.01, .4] } } },
    // 손을 담은 장면이 먼저 오고, 그 뒤에서 무대가 하나씩 뛰어나온다
    dance: { bg: ['down', .14, .66], in: { '06': { x: 40, at: [.2, .58] }, film: { from: '06', s: .34, arc: 6, at: [.44, .9] }, '01': { from: '06', s: .5, arc: 10, at: [.56, 1] }, title: { o: 0, x: 5, at: [.4, .75] } } },
    // 안개가 걷히듯 천천히 드러난다
    wilderness: { bg: ['fade', .04, .4], fog: 1, in: { film: { o: 0, s: 1.12, at: [.34, .98] }, '08': { o: 0, s: 1.1, at: [.6, 1] }, title: { o: 0, at: [.52, .96] } }, out: { film: { x: -12, o: 0, at: [.02, .42] } } },
    // 빛이 옆으로 지나가면서 장면이 그 뒤를 따라 드러난다
    mongsang: { bg: ['side', .06, .52], in: { film: { x: 40, wipe: 1, at: [.3, .94] }, title: { x: -12, o: 0, at: [.42, .9] }, '04': { x: 30, wipe: 1, at: [.5, .97] }, '03': { x: 44, wipe: 1, at: [.56, 1] } }, out: { film: { x: -26, o: 0, at: [0, .4] } } },
    // 헤드셋을 쓰듯 가로로 긴 창이 열리고, 그 뒤에서 도시의 장면들이 나온다
    er: { bg: ['open', .06, .72, 'film'], in: { film: { lens: 1, at: [.2, .68] }, '07': { from: 'film', s: .5, at: [.46, .88] }, '06': { from: 'film', s: .5, at: [.52, .94] }, '04': { from: 'film', s: .5, at: [.58, 1] }, title: { o: 0, s: .95, at: [.52, .86] } }, out: 'stay' },
    // 종이 한 장이 위에서 내려와 덮인다
    faceless: { bg: ['sheet', .08, .86], in: { film: { ride: 1 }, title: { ride: 1 }, '07': { ride: 1 }, '03': { x: 26, o: 0, at: [.6, 1] }, note: { ride: 1 } } },
    // 금잔화 장면이 자라면서 그 둘레로 색이 번진다
    gamma: { bg: ['bloom', .1, .8, '01'], in: { '01': { s: .3, pop: 1, at: [.04, .8] }, film: { y: 30, o: 0, at: [.46, .92] }, '06': { y: 24, o: 0, at: [.56, 1] }, title: { y: 4, o: 0, at: [.5, .9] } }, out: 'stay' },
    // 눈이 감겼다가 다시 뜬다. 뜬 눈에서 빨강부터 파랑까지 차례로 펼쳐진다
    redtoblue: { bg: ['blink', .04, .46], in: { film: { eye: 1, at: [.46, .82] }, red: { from: 'film', s: .6, at: [.54, .84] }, orange2: { from: 'red', s: .9, at: [.58, .88] }, yellow: { from: 'film', s: .8, at: [.62, .92] }, green: { from: 'yellow', s: .8, at: [.66, .96] }, 'blue-crop': { from: 'green', s: .9, at: [.7, 1] }, title: { x: -5, o: 0, at: [.56, .9] } } },
  };
  const turns = $$('.turn');
  if (turns.length && start) {
    const first = start.parentElement, cap = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b), span = (v, [a, b]) => cap((v - a) / (b - a)), soft = v => 1 - (1 - v) ** 2.6, both = v => v < .5 ? 4 * v * v * v : 1 - (2 - 2 * v) ** 3 / 2;
    const S = turns.map(el => { // 장면마다 조각을 모아 둔다
      const plate = $('.plate', el), T = TURN[plate.dataset.k], bits = $$('[data-n]', plate).map(x => ({ el: x, n: x.dataset.n }));
      const bg = $('.bg', plate), [kind, a, b, at] = T.bg; if (['up', 'down', 'side'].includes(kind)) bg.classList.add(`from-${kind}`);
      let bloom = null; if (kind === 'bloom') { bloom = document.createElement('i'); bloom.className = 'bloom'; bloom.hidden = true; plate.prepend(bloom); }
      plate.classList.toggle('off', root.classList.contains('pin'));
      return { el, plate, T, bits, bg, kind, when: [a, b], at, bloom, tx: $('.tx', plate), q: -1, to: 0, was: [-1, -1] };
    });
    let on = false, vh = 0, vw = 0, len = 1, now = -1, raf = 0, last = 0, dir = 1, y0 = scrollY, ride = 0, touch = false, idle = 0, lastTop = 1e9;
    const box0 = b => ({ x: b.el.offsetLeft, y: b.el.offsetTop, w: b.el.offsetWidth, h: b.el.offsetHeight });
    const size = () => {
      on = root.classList.contains('pin'); vh = innerHeight - bar.offsetHeight; vw = root.clientWidth;
      if (!on) return;
      len = $('.spot', turns[0]).offsetTop || 1;
      S.forEach(s => {
        s.from = s.el.getBoundingClientRect().top + scrollY - bar.offsetHeight; s.h = s.plate.offsetHeight; s.bits.forEach(b => { b.box = box0(b); });
        s.has = Object.fromEntries(s.bits.map(b => [b.n, b])); s.was = [-1, -1];
        if (s.kind === 'open') { const c = s.has[s.at].box; s.mid = [c.x + c.w / 2, c.y + c.h / 2]; }
        if (s.bloom) { const c = s.has[s.at].box, x = c.x + c.w / 2, y = c.y + c.h / 2, r = Math.hypot(Math.max(x, vw - x), Math.max(y, s.h - y)) / .58; s.bloom.style.cssText = `left:${x}px;top:${y}px;width:${2 * r}px;height:${2 * r}px`; }
      });
      lastTop = index.getBoundingClientRect().top + scrollY;
    };

    // 조각 하나를 놓는다. m 은 제자리에서 떨어진 정도(0 이면 제자리)
    const put1 = (s, b, f, m, v) => {
      const e = b.el.style;
      if (m <= .0005) { e.transform = e.opacity = e.clipPath = e.transformOrigin = ''; return; }
      let x = (f.x || 0) * vw / 100 * m, y = (f.y || 0) * vh / 100 * m, sx = 1 + ((f.sx || f.s || 1) - 1) * m, sy = 1 + ((f.s || 1) - 1) * m;
      if (f.from) { const o = s.has[f.from].box; x += (o.w ? o.x + o.w / 2 - b.box.x - b.box.w / 2 : vw * 1.08 - b.box.x) * m; y += (o.w ? o.y + o.h / 2 - b.box.y - b.box.h / 2 : 0) * m; }
      if (f.arc) y -= f.arc * vh / 100 * 4 * m * (1 - m);
      e.clipPath = '';
      if (f.lens || f.eye) e.clipPath = `inset(${50 * m}% 0)`;
      if (f.wipe) e.clipPath = `inset(0 ${100 * m}% 0 0)`;
      if (f.crt) { const p = span(v, [0, .55]), q = span(v, [.5, 1]); sx = 1 - .98 * q * q; sy = 1 - .992 * both(p); }
      if (f.win) {
        const w = landing && landing.wins.find(o => o.k === '참여형 설치'), r = w.el.getBoundingClientRect(), p = s.plate.getBoundingClientRect(), k = r.width / b.box.w, c = cap(1 - r.height / (b.box.h * k)) / 2 * 100;
        e.transformOrigin = '0 0'; e.clipPath = `inset(${c * m}% 0)`;
        x = (r.left - p.left - b.box.x) * m; y = (r.top - p.top - b.box.y - c / 100 * b.box.h * k) * m; sx = sy = 1 + (k - 1) * m;
      }
      e.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${sx.toFixed(4)},${sy.toFixed(4)})${f.r ? ` rotate(${(f.r * m).toFixed(2)}deg)` : ''}`;
      e.opacity = f.from || f.pop ? cap(v * 6).toFixed(3) : f.o === undefined ? '' : (1 - m * (1 - f.o)).toFixed(3);
    };
    const NOTE = { y: 3, o: 0, at: [.74, 1] }, GONE = { o: 0, at: [0, .3] };
    const draw = (s, q, out) => { // q 는 들어온 정도, out 은 나간 정도
      if (s.was[0] === q && s.was[1] === out) return; s.was = [q, out];
      const p = s.plate, v = span(q, s.when), hid = q <= 0 || out >= 1, bg = s.bg.style;
      p.classList.toggle('off', hid); p.classList.toggle('pass', q < .8 || out > .2);
      if (hid) { s.cue = false; return; }
      if (s.kind === 'blink' && !s.cue && q > .2) { s.cue = true; const c = $('video', p); if (c && c.readyState) c.currentTime = 0; } // 눈이 나오는 첫 장면에서 뜬다
      const k = both(v); let tx = span(q, s.T.fog ? [.05, .4] : [.55, 1]), carry = 0; bg.opacity = '';
      if (s.kind === 'fade') bg.opacity = v;
      if (s.kind === 'up') bg.transform = `translate3d(0,${(1 - k) * (vh + innerHeight * .6)}px,0)`;
      if (s.kind === 'down') bg.transform = `translate3d(0,${-(1 - k) * (s.h + innerHeight * .6)}px,0)`;
      if (s.kind === 'side') bg.transform = `translate3d(${(1 - k) * vw * 1.7}px,0,0)`;
      if (s.kind === 'sheet') { carry = -(1 - k) * s.h; bg.transform = `translate3d(0,${carry}px,0)`; if (s.tx) s.tx.style.transform = bg.transform; tx = 1; }
      if (s.bloom) { s.bloom.hidden = v >= 1; s.bloom.style.transform = `scale(${(v * v * (3 - 2 * v)).toFixed(4)})`; bg.opacity = span(v, [.6, 1]); }
      if (s.kind === 'blink') bg.opacity = 1;
      if (s.kind === 'open') { const [x, y] = s.mid, o = 1 - k; bg.clipPath = o ? `inset(${(y * o).toFixed(1)}px ${((vw - x) * o).toFixed(1)}px ${((s.h - y) * o).toFixed(1)}px ${(x * o).toFixed(1)}px)` : ''; }
      if (q >= 1) bg.transform = '';
      if (s.tx) s.tx.style.opacity = tx * (1 - span(out, [.1, .5]));
      s.bits.forEach(b => {
        if (out > 0) {
          const f = s.T.out === 'stay' ? null : (s.T.out && s.T.out[b.n]) || GONE, m = f ? span(out, f.at) : 0;
          put1(s, b, f || GONE, f ? (f.o === 0 && !f.x ? m : f.crt ? m : m ** 2.2) : 0, m); if (f && f.crt) b.el.style.opacity = m >= 1 ? 0 : 1; return;
        }
        const f = s.T.in[b.n] || (b.n === 'note' ? NOTE : { o: 0, at: [.5, 1] });
        if (f.ride) { b.el.style.transform = carry ? `translate3d(0,${carry}px,0)` : ''; b.el.style.opacity = b.n === 'note' && q < .9 ? span(q, [.5, .9]) : ''; return; }
        const m = span(q, f.at); put1(s, b, f, 1 - (f.win ? both(m) : soft(m)), m);
      });
    };
    // 첫 화면은 창이 위로 닫히고 글이 옅어진다
    let gone = -1;
    const leave = q => {
      if (gone === q) return; gone = q;
      if (q > 0) landing.openAll();
      first.style.display = q >= 1 ? 'none' : '';
      const c = (el, v) => { el.style.opacity = v >= 1 ? '' : v.toFixed(3); };
      c($('.who', first), 1 - span(q, [.05, .4])); c($('.hint', first), 1 - span(q, [0, .12]));
      $$('.win', first).forEach((w, i) => { const v = span(q, [.02 + i * .03, .34 + i * .03]); if (w.dataset.k === '참여형 설치') w.style.opacity = q > 0 ? 0 : ''; else w.style.clipPath = v ? `inset(0 0 ${(both(v) * 100).toFixed(2)}% 0)` : ''; });
      start.style.pointerEvents = q > 0 ? 'none' : '';
    };
    // 눈이 감길 때는 앞 작품이 위에 남아서 위아래로 닫힌다
    const blink = (i, q) => {
      const s = S[i], n = S[i + 1], e = s.el.style;
      if (!n || n.kind !== 'blink') return;
      const v = span(q, n.when), go = q > 0 && v < 1; e.zIndex = go ? 1 : '';
      const mid = bar.offsetHeight + vh / 2 - s.plate.getBoundingClientRect().top;
      const half = (1 - both(v)) * (vh / 2 + 8); s.plate.style.clipPath = go ? `inset(${(mid - half).toFixed(1)}px 0 ${(s.h - mid - half).toFixed(1)}px 0)` : '';
    };
    const want = () => { const y = scrollY; S.forEach(s => { s.to = cap((y - s.from) / len * 1.04 - .02); }); };
    const frame = t => {
      raf = 0; if (!on) return;
      const dt = Math.min(t - (last || t - 16), 50), k = 1 - Math.exp(-dt / 85); last = t; let more = false;
      S.forEach(s => { if (s.q < 0) s.q = s.to; const d = s.to - s.q; if (Math.abs(d) < .0012) s.q = s.to; else { s.q += d * k; more = true; } });
      S.forEach((s, i) => draw(s, s.q, i + 1 < S.length ? S[i + 1].q : 0)); leave(S[0].q); S.forEach((s, i) => blink(i, i + 1 < S.length ? S[i + 1].q : 0));
      // 박스가 다음 대상을 먼저 찾고, 장면이 따라온다
      let i = -1; S.forEach((s, j) => { const f = s.T.in.film; if (s.q > (f.ride ? .34 : f.win ? .2 : f.at[0] + .08)) i = j; });
      const after = i + 1 < S.length ? S[i + 1].q : 0; box.classList.toggle('hush', on && after > (i < 0 ? .1 : S[i].T.out === 'stay' ? .9 : .22));
      if (scrollY + innerHeight * .5 < lastTop) { now = i; const z = zones.get(i < 0 ? start : S[i].plate); if (z) take(z); }
      paint(); if (more) go(); else { last = 0; note(); }
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(frame); };
    // 위쪽 바의 색. 전환하는 동안에는 바탕이 바뀌는 때에 맞춰 넘어간다
    shadeOf = () => {
      if (!on || scrollY + bar.offsetHeight >= lastTop - 1) return null;
      let i = -1; S.forEach((s, j) => { if (s.q > 0) i = j; });
      if (i < 0) return ['var(--paper)', 'var(--ink)'];
      const s = S[i], [bg, end, ink] = s.plate.dataset.tone.split(' '), q = s.q;
      if (q >= 1) { const k = cap((bar.getBoundingClientRect().bottom - s.plate.getBoundingClientRect().top) / s.h); return [`color-mix(in oklab,${bg},${end} ${Math.round(k * 100)}%)`, ink]; }
      const p = S[i - 1], [, pe, pi] = p ? p.plate.dataset.tone.split(' ') : ['', 'var(--paper)', 'var(--ink)'], pb = p ? p.plate.dataset.tone.split(' ')[0] : pe, kk = p ? cap((p.h - vh) / p.h) : 1;
      const A = `color-mix(in oklab,${pb},${pe} ${Math.round(kk * 100)}%)`, m = both(span(q, s.when)), G = innerHeight * .6, mix = v => [`color-mix(in oklab,${A},${bg} ${Math.round(cap(v) * 100)}%)`, v < .5 ? pi : ink];
      if (s.kind === 'fade') return mix(span(q, s.when));
      if (s.kind === 'up') return mix(1 - (1 - m) * (vh + G) / G);
      if (s.kind === 'down') return mix((s.h + G - (1 - m) * (s.h + G)) / G);
      if (s.kind === 'sheet') return mix(m * s.h > 2 ? 1 : 0);
      if (s.kind === 'blink') return mix(span(q, [s.when[0], s.when[0] + .1]));
      if (s.kind === 'open') return mix((36 - s.mid[1] * (1 - m)) / 28);
      if (s.kind === 'side') { const x = (1 - m) * vw * 1.7; return [`linear-gradient(90deg,${A} ${(x - vw * .7).toFixed(0)}px,${bg} ${x.toFixed(0)}px)`, x < vw * .3 ? ink : pi]; }
      const v = span(q, s.when), r = parseFloat(s.bloom.style.width) / 2 * v * v * (3 - 2 * v), y = parseFloat(s.bloom.style.top) + bar.offsetHeight;
      return [r < 1 ? A : `radial-gradient(circle ${r.toFixed(0)}px at ${s.bloom.style.left} ${y}px,${bg} 58%,${A})`, r * .8 > Math.hypot(parseFloat(s.bloom.style.left) - vw * .2, y) ? ink : pi];
    };

    // 전환 도중에 손을 떼면 가던 쪽으로 마저 넘어간다
    const stop = () => { cancelAnimationFrame(ride); ride = 0; };
    const travel = (to, ms, done) => { stop(); const a = scrollY, d = to - a, t0 = performance.now(), f = t => { const v = cap((t - t0) / ms); scrollTo({ top: a + d * both(v), behavior: 'instant' }); ride = v < 1 ? requestAnimationFrame(f) : 0; if (!ride && done) done(); }; if (Math.abs(d) > 1) ride = requestAnimationFrame(f); };
    const rest = () => {
      if (!on || ride || touch) return;
      const s = S.find(s => scrollY > s.from + 2 && scrollY < s.from + len - 2); if (!s) return;
      const p = (scrollY - s.from) / len, ahead = dir > 0 ? p > .1 : p > .9; travel(ahead ? s.from + len + 1 : s.from, 340 + 540 * (ahead ? 1 - p : p));
    };
    addEventListener('scroll', () => { const y = scrollY; if (y !== y0) dir = y > y0 ? 1 : -1; y0 = y; if (!on) return; want(); go(); if (!ride) { clearTimeout(idle); idle = setTimeout(rest, 130); } }, { passive: true });
    addEventListener('wheel', () => { if (ride) stop(); }, { passive: true });
    addEventListener('touchstart', () => { touch = true; stop(); clearTimeout(idle); }, { passive: true });
    ['touchend', 'touchcancel'].forEach(n => addEventListener(n, ev => { touch = ev.touches.length > 0; clearTimeout(idle); idle = setTimeout(rest, 130); }, { passive: true }));
    addEventListener('keydown', () => { if (ride) stop(); });

    // '다음 작품'은 전환을 한 번 거쳐 넘어가고, 먼 곳으로 가는 메뉴는 전환을 건너뛴다
    document.addEventListener('click', ev => {
      const a = ev.target.closest('a[href^="#"]'); if (!a || !on || ev.metaKey || ev.ctrlKey) return;
      const id = a.getAttribute('href').slice(1) || 'top'; if (id === 'main') return;
      const s = S.find(s => s.plate.dataset.k === id), el = document.getElementById(id); if (!el) return;
      const to = s ? s.from + len + 1 : id === 'top' ? 0 : el.getBoundingClientRect().top + scrollY - bar.offsetHeight;
      ev.preventDefault(); history.pushState(null, '', id === 'top' ? location.pathname : `#${id}`);
      if (Math.abs(to - scrollY) < innerHeight * 3.2) { travel(to, s ? 1300 : 900); return; }
      const jump = () => { stop(); scrollTo({ top: to, behavior: 'instant' }); want(); S.forEach(s => { s.q = s.to; }); frame(performance.now()); };
      if (document.startViewTransition) document.startViewTransition(jump); else jump();
    });
    // 키보드로 링크를 옮겨 다닐 때 그 장면으로 간다
    S.forEach(s => s.plate.addEventListener('focusin', ev => { if (on && s.q < .99 && ev.target.matches(':focus-visible')) { stop(); scrollTo({ top: s.from + len + 1, behavior: 'instant' }); } }));

    // 창 크기가 바뀌면 보던 장면의 같은 자리를 지킨다
    let keep = null, was = '';
    const note = () => { keep = scrollY >= lastTop - bar.offsetHeight ? ['list', scrollY - lastTop] : now < 0 ? null : [now, Math.max(0, scrollY - S[now].from - len - 1)]; };
    const fresh = () => {
      size(); if (!on) return;
      const key = `${vw} ${len}`; if (was && key !== was && keep && scrollY > 10) scrollTo({ top: keep[0] === 'list' ? lastTop + keep[1] : S[keep[0]].from + len + 1 + Math.min(keep[1], Math.max(0, S[keep[0]].h - vh)), behavior: 'instant' });
      was = key; want(); S.forEach(s => { s.q = s.to; }); go();
    };
    turned = fresh;
    pinned = () => {
      const i = on ? now : S.reduce((n, s, j) => (s.plate.getBoundingClientRect().top < innerHeight * .5 ? j : n), -1), old = on; root.classList.toggle('pin', !still);
      S.forEach(s => { s.bits.forEach(b => { b.el.style.transform = b.el.style.opacity = b.el.style.clipPath = ''; }); s.bg.style.cssText = s.plate.style.clipPath = s.el.style.zIndex = ''; if (s.tx) s.tx.style.cssText = ''; if (s.bloom) s.bloom.hidden = true; s.plate.classList.remove('off', 'pass'); });
      if (still) { gone = -1; first.style.display = ''; $$('.win', first).forEach(w => { w.style.clipPath = w.style.opacity = ''; }); $$('.who,.hint', first).forEach(x => { x.style.opacity = ''; }); start.style.pointerEvents = ''; }
      const far = scrollY + innerHeight * .5 >= lastTop ? scrollY - lastTop : null; size(); lastTop = index.getBoundingClientRect().top + scrollY;
      was = ''; if (old !== on && scrollY > 10) { const s = S[i]; scrollTo({ top: far !== null ? lastTop + far : s ? (on ? s.from + len + 1 : s.plate.getBoundingClientRect().top + scrollY - bar.offsetHeight) : 0, behavior: 'instant' }); }
      if (on) fresh();
    };
    fresh();
  }

  // 작품 전체
  const wall = $('.wall');
  if (wall) {
    const tiles = $$('li', wall), pic = new Map(tiles.map(t => [t, $('.pic', t)])), word = new Map(tiles.map(t => [t, $('.t', t)])), film = new Map(tiles.map(t => [t, $('video', t)]));
    let cur = null, rest = false, near = false, P = new Map();
    const shown = () => tiles.filter(t => !t.hidden);
    const mark = li => {
      if (cur) cur.classList.remove('hit');
      cur = li;
      if (!li) return;
      li.classList.add('hit');
      const d = TILE[li.dataset.k] || {};
      aim({ where: trace(pic.get(li), d, film.get(li)), moving: !still }, d.n ? `${d.n} ${d.s}` : '');
    };
    // 가리킨 작품의 색으로 바탕을 물들인다
    const wash = $$('.wash i', index); let side = 0, gone = 0;
    const tint = li => {
      tone = li ? li.dataset.tone.split(' ') : null;
      const s = index.style;
      if (tone) { s.setProperty('--ink', tone[1]); s.setProperty('--soft', tone[1]); } else ['--ink', '--soft'].forEach(n => s.removeProperty(n));
      // 앞 색 위에 다음 색이 떠오르고, 다 떠오르면 앞 색을 거둔다
      const old = wash[side]; clearTimeout(gone);
      if (tone) { side ^= 1; const now = wash[side]; now.style.background = tone[0]; now.style.zIndex = 1; old.style.zIndex = 0; now.classList.add('on'); gone = setTimeout(() => old.classList.remove('on'), 520); } else wash.forEach(w => w.classList.remove('on'));
      paint();
    };
    // 둘레의 영상이 비켜난다. 가리킨 영상은 그 자리에 둔다
    const push = li => {
      const a = li && P.get(li), W = wall.clientWidth;
      shown().forEach(t => {
        if (t === li) return;
        const p = P.get(t); let x = 0, y = 0;
        if (a) { const dx = p.x + p.w / 2 - a.x - a.w / 2, dy = p.y + p.h / 2 - a.y - a.h / 2, d = Math.hypot(dx, dy) || 1, R = W * .16 + Math.max(a.w, a.h) / 2; if (d < R) { const k = (1 - d / R) * W * .062 + 8; x = dx / d * k; y = dy / d * k; } }
        t.style.setProperty('--px', `${x}px`); t.style.setProperty('--py', `${y}px`);
      });
    };

    /* 흐름 짜기. 영상은 크기를 달리해 좌우로 어긋나게 겹쳐 내려가고, 제목은 자기 영상의 모서리 가운데 비어 있는 곳에 붙는다.
       제목 자리를 먼저 지키고 그 둘레 14px 안에 다른 영상을 놓지 않아서, 제목이 가려지거나 옆 영상의 제목처럼 보이지 않는다. 작은 영상이 언제나 큰 영상 앞에 온다 */
    const flow = () => {
      const L = shown(), W = wall.clientWidth, sm = small.matches, few = L.length < 14 ? 1.15 : 1, dpr = Math.min(devicePixelRatio || 1, sm ? 2.4 : 1.6), g = sm ? 8 : 12, side = sm ? 14 : 24;
      wall.classList.add('flow');
      const S = sm ? [.54, .31, .42, .29, .48, .34, .6, .3, .39, .46, .29] : [.25, .125, .175, .11, .21, .14, .295, .115, .165, .1, .23, .13, .19];
      const step = sm ? [.62, .56, .7, .58, .66] : [.4, .52, .43, .6, .36, .48],
        lane = sm ? [-.2, .22, -.04, .26, -.24, .1] : [-.24, .17, -.05, .29, -.31, .06, .23, -.15];
      let year = 0; L.forEach((t, i) => { t.classList.toggle('yy', t.dataset.y !== year); year = t.dataset.y; t.classList.toggle('big', S[i % S.length] > (sm ? .42 : .16)); });
      const caps = sm ? [W * .46, 118] : [W * .24, 150], sizes = caps.map(c => { L.forEach(t => { word.get(t).style.maxWidth = `${c}px`; }); return L.map(t => [word.get(t).offsetWidth + 1, word.get(t).offsetHeight]); });
      // 제목이 붙는 자리의 순서. 작품마다 먼저 보는 모서리가 달라서 한 줄로 늘어서지 않는다
      const TURN = ['rb', 'bl', 'lt', 'br', 'rt', 'bi', 'lb', 'tl'], T = []; P = new Map(); let y = 0, floor = 0;
      const hit = (a, b, m) => a[0] < b[0] + b[2] + m && a[0] + a[2] > b[0] - m && a[1] < b[1] + b[3] + m && a[1] + a[3] > b[1] - m;
      L.forEach((t, i) => {
        const r = +t.style.getPropertyValue('--r'), a = S[i % S.length] * W * few, w = Math.min(a * Math.sqrt(r), W * (sm ? .68 : .36), t.dataset.px / dpr), h = w / r;
        const turn = .5 + .09 * Math.sin(y / W * (sm ? 1.5 : 3.6)) + lane[i % lane.length], x = Math.min(Math.max(W * turn - w / 2, sm ? -W * .04 : W * .015), W - w + (sm ? W * .04 : -W * .015));
        let best = null, yy = y;
        for (let n = 0; n < 90 && !best; n++, yy += 8) {
          const R = [x, yy, w, h];
          if (T.some(q => hit(R, q, 14))) continue;
          for (let c = 0; c < caps.length && !best; c++) {
            const [tw, th] = sizes[c][i], at = { rb: [x + w + g, yy + h - th], rt: [x + w + g, yy], lb: [x - g - tw, yy + h - th], lt: [x - g - tw, yy], bl: [x, yy + h + 5], br: [x + w - tw, yy + h + 5], bi: [x + w * .34, yy + h + 5], tl: [x, yy - th - 4] };
            for (let k = 0; k < 8; k++) {
              const key = TURN[(k * 3 + i * 3) % 8], [tx, ty] = at[key], Q = [tx, ty, tw, th];
              if (tx < side || tx + tw > W - side || ty < 0 || hit(Q, R, 3) || T.some(q => hit(Q, q, 6)) || [...P.values()].some(p => hit(Q, [p.x, p.y, p.w, p.h], 14))) continue;
              best = { Q, key, c }; break;
            }
          }
          if (best) break;
        }
        if (!best) { yy = floor + 10; best = { Q: [Math.max(side, Math.min(x, W - side - sizes[1][i][0])), yy + h + 5, ...sizes[1][i]], key: 'bl', c: 1 }; }
        P.set(t, { x, y: yy, w, h, i }); T.push(best.Q);
        const q = word.get(t).style; q.maxWidth = `${caps[best.c]}px`; q.left = `${best.Q[0]}px`; q.top = `${best.Q[1]}px`; q.textAlign = best.key[0] === 'l' ? 'right' : 'left';
        floor = Math.max(floor, yy + h, best.Q[1] + best.Q[3]);
        y = yy + h * step[i % step.length];
      });
      [...P].sort((a, b) => b[1].w * b[1].h - a[1].w * a[1].h).forEach(([t, p], z) => { const s = pic.get(t).style; s.left = `${p.x}px`; s.top = `${p.y}px`; s.width = `${p.w}px`; s.zIndex = z + 1; });
      wall.style.height = `${floor + 4}px`;
    };
    flow(); refit.push(() => { flow(); push(null); });

    // 좌라락: 아직 보지 않은 영상은 앞 영상에 포개져 있다가, 화면에 들어오면 차례로 제자리까지 미끄러져 나온다
    const wait = new Set(); let line = [], due = 0, deal = 0;
    if (!still) tiles.forEach(t => { if (pic.get(t).getBoundingClientRect().top > innerHeight * .8) { t.classList.add('pre'); wait.add(t); } });
    const spread = () => {
      deal = 0;
      const L = shown(), now = performance.now(), gap = Math.min(64, 640 / line.length); due = Math.max(due, now);
      line.sort((a, b) => P.get(a).i - P.get(b).i).forEach(t => {
        const p = P.get(t), q = P.get(L[p.i - 1]) || p, W = wall.clientWidth; let dx = q.x + q.w / 2 - p.x - p.w / 2, dy = q.y + q.h / 2 - p.y - p.h / 2; const far = Math.hypot(dx, dy), k = Math.min(1, W * .5 / (far || 1));
        const delay = Math.min(due - now, 700); due += gap;
        t.classList.remove('pre');
        if (still) return;
        pic.get(t).animate([{ transform: `translate(${dx * k}px,${dy * k}px) scale(.8)`, opacity: 0 }, { opacity: 1, offset: .16 }, { transform: 'none', opacity: 1 }], { duration: 900, delay, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' });
        word.get(t).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: delay + 380, fill: 'backwards' });
      });
      line = []; soon(420);
    };
    const io = new IntersectionObserver(l => { l.forEach(x => { const t = x.target.closest('li'); if (x.isIntersecting && wait.delete(t)) line.push(t); }); if (line.length && !deal) deal = requestAnimationFrame(spread); }, { rootMargin: '0px 0px -7% 0px' });
    wait.forEach(t => io.observe(pic.get(t)));
    const all = () => { wait.forEach(t => t.classList.remove('pre')); wait.clear(); };
    stills.push(() => { if (still) all(); roll(); });

    // 화면에 보이는 영상만 재생한다. 컴퓨터는 열 개, 휴대폰은 네 개까지
    let rt = 0;
    const soon = ms => { clearTimeout(rt); rt = setTimeout(roll, ms); };
    const roll = () => {
      const max = small.matches ? 4 : 10, H = innerHeight;
      const L = still || !near ? [] : shown().filter(t => !wait.has(t)).map(t => { const r = pic.get(t).getBoundingClientRect(), v = Math.min(r.bottom, H) - Math.max(r.top, 0); return [t, t === cur ? 9 : v <= 0 ? 0 : v / r.height + r.width / innerWidth]; }).filter(x => x[1] > .3).sort((a, b) => b[1] - a[1]).slice(0, max).map(x => x[0]), on = new Set(L);
      let late = 0;
      tiles.forEach(t => { const v = film.get(t); if (!on.has(t)) { if (!v.paused) v.pause(); const r = pic.get(t).getBoundingClientRect(); if (r.bottom < -H * 2 || r.top > H * 3) unload(v); return; } if (!v.paused) return; if (v.getAttribute('src')) v.play().catch(() => {}); else setTimeout(() => { if (on.has(t) && near) play(v); }, late++ * 70); });
    };
    tiles.forEach(t => film.get(t).addEventListener('playing', ev => ev.target.classList.add('live')));
    watch([wall], x => { near = x; soon(60); }, '10% 0px');

    $$('.filter button').forEach((b, _, L) => b.addEventListener('click', () => {
      all(); push(null); tint(null); wall.classList.remove('look');
      const f = b.dataset.f, was = new Map(shown().map(t => [t, pic.get(t).getBoundingClientRect()]));
      L.forEach(x => x.setAttribute('aria-pressed', x === b));
      tiles.forEach(t => { t.hidden = !!f && !t.dataset.cat.split(' ').includes(f); });
      flow();
      if (!still) shown().forEach((t, i) => {
        const a = was.get(t), im = pic.get(t), r = im.getBoundingClientRect(), o = { duration: a ? 700 : 340, delay: Math.min(i * 14, 160), easing: 'cubic-bezier(.32,.72,0,1)', fill: 'backwards' };
        if (r.bottom < -200 || r.top > innerHeight + 200) return;
        im.animate(a ? [{ transformOrigin: '0 0', transform: `translate(${a.left - r.left}px,${a.top - r.top}px) scale(${a.width / r.width},${a.height / r.height})` }, { transformOrigin: '0 0', transform: 'none' }] : [{ opacity: 0 }, { opacity: 1 }], o);
        word.get(t).animate([{ opacity: 0 }, { opacity: 0, offset: .5 }, { opacity: 1 }], o);
      });
      measure(); soon(300);
      const go = shown().find(t => pic.get(t).getBoundingClientRect().bottom > 80);
      clearTimeout(timer); later(() => { if (zone === me) { rest = false; mark(go); if (!small.matches) later(idle, 1800); } }, still ? 0 : 620);
    }));

    // 가리키는 것이 없으면 화면에 보이는 작품을 차례로 짚는다. 휴대폰은 스크롤을 멈췄을 때 가운데 작품을 짚고 바탕을 물들인다
    const view = () => shown().filter(t => { const r = pic.get(t).getBoundingClientRect(); return !wait.has(t) && r.top > 60 && r.bottom < innerHeight; });
    const idle = () => { if (rest || still || small.matches) return; const L = view(); if (L.length) mark(L[(L.indexOf(cur) + 5) % L.length]); later(idle, 2100); };
    const centre = () => { if (!small.matches || zone !== me) return; const y = innerHeight * .46; let b = null, d = 1e9; for (const t of shown()) { const r = pic.get(t).getBoundingClientRect(), e = Math.abs((r.top + r.bottom) / 2 - y); if (e < d) { d = e; b = t; } } if (b && b !== cur) { mark(b); tint(b); } };
    // 스크롤하는 동안 마우스 밑으로 지나가는 영상에는 반응하지 않고, 멈췄을 때 마우스 밑에 있는 영상만 가리킨 것으로 본다
    let stop = 0, rolling = false, under = null;
    addEventListener('scroll', () => { if (!near) return; rolling = true; clearTimeout(stop); stop = setTimeout(() => { rolling = false; if (under) { point(under); under = null; } centre(); roll(); }, 170); }, { passive: true });
    const me = { enter: () => { rest = false; if (small.matches) later(centre, 200); else later(idle, 500); }, leave: () => { mark(null); tint(null); push(null); wall.classList.remove('look'); } };
    middle(index, me);
    const point = t => { take(me); rest = true; clearTimeout(timer); clearTimeout(back); wall.classList.add('look'); mark(t); push(t); tint(t); soon(0); };
    let back = 0;
    const away = () => { clearTimeout(back); back = setTimeout(() => { rest = false; wall.classList.remove('look'); push(null); tint(null); later(idle, 1300); }, 140); };
    tiles.forEach(t => {
      [pic.get(t), word.get(t)].forEach(x => { x.addEventListener('pointerenter', ev => { if (ev.pointerType !== 'mouse') return; if (rolling) under = t; else point(t); }); x.addEventListener('pointerleave', ev => { if (ev.pointerType !== 'mouse') return; under = null; if (rest) away(); }); });
      t.addEventListener('focusin', () => { if (!small.matches) point(t); });
      t.addEventListener('focusout', () => { if (!small.matches) away(); });
    });
  }

  // 소개 아래에 서 있는 것들
  const cast = $$('.cast li');
  if (cast.length) {
    let i = -1, held = false;
    const mark = n => { cast.forEach((x, j) => x.classList.toggle('hit', j === n)); if (n < 0) return; const im = $('img', cast[n]); aim({ where: () => { const r = page(im.getBoundingClientRect()); return [r[0] - 6, r[1] - 6, r[2] + 12, r[3] + 12]; } }, $('a', cast[n]).dataset.name); };
    const step = () => { if (held || still) return; i = (i + 1) % cast.length; mark(i); later(step, 1800); };
    const me = { enter: () => { i = -1; if (still) mark(0); else step(); }, leave: () => mark(-1) };
    middle($('.cast'), me);
    cast.forEach((x, n) => { x.addEventListener('pointerenter', ev => { if (ev.pointerType === 'mouse') { take(me); held = true; clearTimeout(timer); i = n; mark(n); } }); x.addEventListener('pointerleave', () => { held = false; later(step, 1400); }); });
  }

  // 작품 페이지의 다음 작품
  const next = $('.next');
  if (next) {
    const im = $('.pic', next), v = $('video', next), d = TILE[next.dataset.k];
    middle(next, { enter: () => { next.classList.add('hit'); aim({ where: trace(im, d, v), moving: !still }, d && d.n ? `${d.n} ${d.s}` : ''); } });
    v.addEventListener('playing', () => v.classList.add('live'));
    let on = false; watch([im], x => { on = x; if (x) play(v); else v.pause(); }); stills.push(() => { if (on) play(v); });
  }

  // 화면 가운데 선에 걸친 구역이 박스를 가져간다. 맨 아래까지 내리면 마지막 구역이 가져간다
  if (zones.size) {
    const list = [...zones.keys()], io = new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting && !(root.classList.contains('pin') && x.target.closest('.plates,.first'))) take(zones.get(x.target)); }), { rootMargin: '-46% 0px -46% 0px' });
    list.forEach(x => io.observe(x));
    // 맨 아래에 닿았는지는 보이지 않는 표시로 안다. 스크롤할 때마다 문서 높이를 재지 않는다
    const foot = document.createElement('i'); foot.style.cssText = 'display:block;height:1px;margin-top:-1px'; foot.setAttribute('aria-hidden', 'true'); document.body.append(foot);
    watch([foot], x => { if (x && scrollY > 40) take(zones.get(list[list.length - 1])); }, '0px 0px 40px 0px');
    document.fonts && document.fonts.ready.then(() => { refit.forEach(f => f()); measure(); wake(); });
  }

  // 메뉴에 지금 있는 곳을 표시한다
  const marks = $$('.top nav a');
  if ($('.home')) watch([$('#works'), $('#about')], (on, el) => { const a = marks.find(m => m.dataset.at === el.id); if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }, '-50% 0px -50% 0px');

  // 누른 그림이 다음 페이지의 큰 화면으로 이어진다
  document.addEventListener('click', ev => {
    const a = ev.target.closest('a[href*=".html"]');
    if (!a || still || ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.shiftKey || !('onpageswap' in window)) return;
    const li = a.closest('.wall li'), p = a.closest('.plate'), el = p ? $('.see', p) : li ? $('.pic', li) : a.matches('.win') ? a : a.matches('.next') ? $('.pic', a) : null;
    $$('.hero').forEach(h => { h.style.viewTransitionName = 'none'; });
    if (el) { el.style.viewTransitionName = 'shot'; setTimeout(() => { el.style.viewTransitionName = ''; }, 1500); }
  });

  // 작품 페이지: 전체 영상은 눌렀을 때만 유튜브에서 불러온다
  const hero = $('.hero'), clip = hero && $('video', hero);
  if (clip) { watch([clip], on => { if (on) play(clip); else clip.pause(); }); stills.push(() => play(clip)); }
  $$('[data-yt]').forEach(a => a.addEventListener('click', ev => {
    if (!hero || !location.protocol.startsWith('http') || /claude/.test(location.hostname) || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    ev.preventDefault();
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${a.dataset.yt}?autoplay=1&rel=0`;
    f.title = `${$('h1').textContent} 영상`; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin';
    hero.replaceChildren(f); hero.classList.add('playing');
    hero.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
    f.focus();
  }));
})();
