(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  // 그리드가 쓰는 폭. 스크롤바를 뺀 값이라 100vw 보다 정확하다
  const fit = () => root.style.setProperty('--w', `${root.clientWidth}px`);
  fit();
  addEventListener('resize', fit);
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  let still = store.get('still') ? store.get('still') === '1' : reduced.matches;

  // 다른 페이지에서 '작품 전체'나 '소개'로 들어오면 긴 스크롤 없이 그 자리에서 연다
  const aim = location.hash && document.getElementById(location.hash.slice(1));
  const nav = performance.getEntriesByType('navigation')[0];
  const returned = !!nav && nav.type === 'back_forward';
  if (aim && !returned) {
    const jump = () => aim.scrollIntoView({ behavior: 'instant' });
    jump();
    addEventListener('load', jump, { once: true });
  }

  // 영상 재생: 화면에 보이는 것만, '움직임 끄기'를 누르면 모두 멈춘다
  const play = v => {
    if (!v || v.tagName !== 'VIDEO') return;
    if (!v.src && v.dataset.src) v.src = v.dataset.src;
    if (still) { v.removeAttribute('autoplay'); v.pause(); } else v.play().catch(() => {});
  };
  // 요소가 화면에 들어오고 나갈 때만 알려 준다. 스크롤마다 계산하지 않는다
  const watch = (els, fn, margin = '0px') => {
    const io = new IntersectionObserver(l => l.forEach(x => fn(x.isIntersecting, x.target)), { rootMargin: margin });
    els.forEach(x => io.observe(x));
  };

  const mark = (el, on) => { if (on) el.setAttribute('aria-current', 'true'); else el.toggleAttribute('aria-current', false); };

  let refresh = () => {};
  const btn = $('.still');
  const label = () => { $('span', btn).textContent = still ? '움직임 켜기' : '움직임 끄기'; btn.classList.toggle('off', still); root.classList.toggle('quiet', still); };
  btn.addEventListener('click', () => { still = !still; store.set('still', still ? '1' : '0'); label(); refresh(); });
  label();

  // 첫 화면: 사각형 띠. 〈BLUE〉 첫 장면처럼 큰 사각형 하나와 앞뒤의 작은 사각형이 한 칸씩 지나간다
  const reel = $('.reel');
  if (reel) {
    const top = $('.top'), stage = $('.stage'), belt = $('.belt'), holder = $('.hold'), cells = $$('.cell'), says = $$('.say'), stops = $$('.stop'), dots = $$('.dots a');
    const theme = $('meta[name=theme-color]'), washes = $$('.wash'), home = says[0].dataset, last = cells.length - 1;
    const small = matchMedia('(max-width:820px),(max-aspect-ratio:1/1),(max-height:520px)'); // css/site.css 와 같은 조건
    const curve = getComputedStyle(root).getPropertyValue('--step').trim();
    const px = v => `${v.toFixed(2)}px`;
    let now = 0, seen = true, busy = false, running = false, cutTimer = 0, inkTimer = 0, endTimer = 0;
    let vw = 0, vh = 0, bar = 0, edge = 0, gap = 0, col = 0, D = 0, bx = 0, by = 0, nx = 0, edges = [], end = 0;

    // 칸 계산: 큰 사각형은 칸 수에 딱 맞추고, 오른쪽 마지막 한 칸은 다음 작품이 쓴다
    const measure = () => {
      const cs = getComputedStyle(top), n = +getComputedStyle(root).getPropertyValue('--n');
      vw = root.clientWidth; vh = stage.clientHeight; bar = top.offsetHeight;
      edge = parseFloat(cs.paddingLeft); gap = parseFloat(cs.columnGap);
      col = (vw - 2 * edge - (n - 1) * gap) / n;
      const span = k => k * col + (k - 1) * gap;
      if (n === 4) {
        D = Math.min(span(3), holder.offsetHeight);
        bx = edge; by = holder.offsetTop;
      } else {
        const foot = small.matches ? 16 : 72, room = vh - bar - foot - 16;
        let k = 5;
        while (k > 3 && span(k) > room) k--;
        D = Math.min(span(k), room);
        bx = edge + (11 - k) * (col + gap); by = bar + (vh - bar - foot - D) / 2;
      }
      nx = vw - edge - col - bx;
      stage.style.setProperty('--D', px(D)); stage.style.setProperty('--bx', px(bx)); stage.style.setProperty('--by', px(by));
      const cx = bx + D / 2, cy = by + D / 2;
      stage.style.setProperty('--k', (2 * Math.max(cx, vw - cx, cy, vh - cy) / D + .05).toFixed(3));
      if (!small.matches) edges = stops.map(s => s.getBoundingClientRect().top + scrollY);
      end = $('.index').getBoundingClientRect().top + scrollY;
    };

    // 가운데에서 r칸 떨어진 사각형의 자리와 크기. 사이 간격은 움직이는 동안에도 늘 같다
    const spot = r => {
      const out = small.matches ? -(edge + col + gap) : -(col + gap);
      const at = [[out - gap, 0], [out, col], [0, D], [nx, col], [nx + col + gap, 0]];
      const p = Math.max(0, Math.min(4, r + 2)), i = Math.min(3, Math.floor(p)), f = p - i;
      return [at[i][0] + (at[i + 1][0] - at[i][0]) * f, at[i][1] + (at[i + 1][1] - at[i][1]) * f];
    };
    const lay = (at = now) => cells.forEach((c, k) => {
      const [x, s] = spot(k - at);
      c.style.transform = `translate3d(${px(x)},0,0) scale(${Math.max(.0001, s / D).toFixed(5)})`;
      c.classList.toggle('now', k === now);
      if (Math.abs(k - at) < 2) c.classList.add('near'); else if (!running) c.classList.remove('near');
    });
    const tint = (el, c) => { el.style.setProperty('--bg', c.bg); el.style.setProperty('--ink', c.ink); };
    const media = k => cells[k] && cells[k].firstElementChild;
    const rest = () => cells.forEach((c, k) => { const m = media(k); if (k !== now && m.pause) m.pause(); });

    // 글과 색은 띠가 건너뛰는 순간에 한꺼번에 바뀐다
    const words = () => {
      const c = says[now].dataset;
      says.forEach((s, k) => s.classList.toggle('on', k === now));
      dots.forEach((d, k) => mark(d, k === now));
      stage.classList.toggle('on', now > 0);
      stage.style.setProperty('--ink', c.ink);
      if (seen) { tint(top, c); theme.content = c.bg; }
      enter.textContent = now ? '작품 보기' : all;
      enter.href = cells[now].getAttribute('href') || '#works';
      count.textContent = now ? `${now} / ${last}` : hint;
      prev.hidden = !now;
      try { sessionStorage.setItem('deck', now); } catch {}
    };
    const paint = (quick, rush) => {
      const c = says[now].dataset, [band, main] = washes;
      washes.forEach(w => w.classList.remove('run'));
      if (quick || c.bg === stage.dataset.c) { stage.style.setProperty('--bg', c.bg); stage.dataset.c = c.bg; return; }
      stage.style.setProperty('--bg', stage.dataset.c || home.bg);
      band.style.setProperty('--c', c.ink); main.style.setProperty('--c', c.bg);
      void band.offsetWidth;
      if (!rush) band.classList.add('run'); // 빠르게 넘길 때는 띠를 빼서 번쩍이지 않게 한다
      main.classList.add('run');
      stage.dataset.c = c.bg;
    };
    washes[1].addEventListener('animationend', () => { stage.style.setProperty('--bg', stage.dataset.c); washes.forEach(w => w.classList.remove('run')); });

    // 다음 작품의 영상과 그다음 이미지는 띠가 멈춰 있을 때 미리 풀어 둔다. 움직이는 도중에 하면 끊긴다
    const ready = () => {
      if (still) return;
      const n = media(now + 1), m = media(now + 2);
      if (n && n.dataset.src && !n.src) { n.preload = 'auto'; n.src = n.dataset.src; }
      if (m && !m.dataset.warm) { m.dataset.warm = 1; const i = new Image(); i.src = m.poster || m.src; if (i.decode) i.decode().catch(() => {}); }
    };

    const go = (i, o = {}) => {
      i = Math.max(0, Math.min(last, i));
      if (i === now && !o.force) return;
      const quick = still || o.quick, rush = running || o.tail;
      clearTimeout(cutTimer); clearTimeout(inkTimer); clearTimeout(endTimer);
      now = i; running = !quick;
      belt.classList.remove('shut', 'opening');
      belt.classList.toggle('go', !quick); belt.classList.toggle('rush', !!rush);
      says[0].parentNode.classList.toggle('hop', !quick);
      drop();
      lay();
      if (seen) play(media(now));
      if (quick) { paint(true); words(); rest(); ready(); return; }
      cutTimer = setTimeout(() => { paint(false, rush && !o.tail); rest(); inkTimer = setTimeout(words, 100); }, rush ? 30 : 250);
      endTimer = setTimeout(() => { running = false; belt.classList.remove('go', 'rush'); lay(); ready(); }, rush ? 380 : 830);
    };
    const to = i => {
      if (small.matches) return go(i);
      scrollTo({ top: edges[i], behavior: 'instant' });
      go(i);
    };

    const enter = $('.enter'), turn = $('.turn'), prev = $('.prev'), count = $('.count'), hint = count.textContent, all = enter.textContent;
    const next = () => to(now < last ? now + 1 : 1);
    turn.addEventListener('click', next);
    prev.addEventListener('click', () => { to(now - 1); if (!now) turn.focus({ preventScroll: true }); });
    dots.forEach((d, k) => d.addEventListener('click', ev => { ev.preventDefault(); to(k); }));
    addEventListener('keydown', ev => {
      if (!seen || ev.altKey || ev.ctrlKey || ev.metaKey || (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft')) return;
      if (ev.key === 'ArrowRight' ? now < last : now) { ev.preventDefault(); to(now + (ev.key === 'ArrowRight' ? 1 : -1)); }
    });

    // 큰 사각형이 옆으로, 이어서 위아래로 열린다. 놓으면 닫히고, 누르면 그대로 작품 페이지의 첫 장면이 된다
    let wide = [], held = false;
    const widen = (height, ms) => {
      const c = cells[now], t = { duration: ms, easing: curve, fill: 'both' };
      c.classList.add('wide');
      const under = by + D - (bar + height);
      wide = [c.animate([{ left: '0px', width: px(D) }, { left: px(-bx), width: px(vw) }], t),
        c.animate([{ bottom: '0px', height: px(D) }, { bottom: px(under), height: px(height) }], { ...t, delay: ms * .1 })];
    };
    const shut = atOnce => {
      const a = wide, c = $('.cell.wide'); wide = [];
      if (!c) return;
      const done = () => { a.forEach(x => x.cancel()); c.classList.remove('wide'); };
      if (atOnce) return done();
      a.forEach(x => { x.updatePlaybackRate(-1.6); x.play(); });
      Promise.all(a.map(x => x.finished)).then(done, () => {});
    };
    const enterWork = href => {
      if (busy) return;
      if (still || scrollY > (small.matches ? 4 : end)) { location.href = href; return; }
      busy = true;
      const h = innerHeight, H = small.matches && innerWidth <= innerHeight || innerWidth <= 820 ? Math.min(h * .62, vw * .75) : Math.min(h * .64, vw * .5625);
      if (wide.length) shut(true);
      widen(H, 620);
      setTimeout(() => stage.classList.add('out'), 230);
      setTimeout(() => {
        // 보던 순간을 넘겨서 다음 페이지가 같은 장면에서 이어지게 한다
        try {
          const v = media(now), at = { t: (v.currentTime || 0) + .08 };
          if (v.videoWidth) { try { const k = document.createElement('canvas'); k.width = 960; k.height = Math.round(960 * v.videoHeight / v.videoWidth); k.getContext('2d').drawImage(v, 0, 0, k.width, k.height); at.pic = k.toDataURL('image/jpeg', .72); } catch {} }
          sessionStorage.came = JSON.stringify(at);
        } catch {}
        location.href = href;
      }, 640);
    };
    addEventListener('pageshow', ev => { if (ev.persisted) { busy = false; shut(true); stage.classList.remove('out'); if (seen) play(media(now)); } });
    const plain = ev => !(ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey);
    let press = 0, skip = false;
    belt.addEventListener('dragstart', ev => ev.preventDefault());
    belt.addEventListener('pointerdown', ev => {
      skip = false;
      if (small.matches || ev.button || busy || !ev.target.closest('.now')) return;
      press = setTimeout(() => { held = true; skip = true; widen(vh - bar, still ? 1 : 560); }, 230);
    });
    const release = () => { clearTimeout(press); if (held) { held = false; shut(still); } };
    ['pointerup', 'pointercancel', 'blur'].forEach(t => addEventListener(t, release));
    belt.addEventListener('click', ev => {
      const c = ev.target.closest('.cell');
      if (!c || !plain(ev)) return;
      ev.preventDefault();
      if (skip) { skip = false; return; }
      const k = cells.indexOf(c);
      if (k !== now) to(k); else if (!now) next(); else enterWork(c.href);
    });
    [enter, ...$$('.say h2 a')].forEach(a => a.addEventListener('click', ev => {
      if (!now || !plain(ev)) return;
      ev.preventDefault(); enterWork(a.href);
    }));

    // 휴대폰: 손가락을 따라 띠가 움직인다
    let sx = null, sy = 0, st = 0, drag = 0;
    stage.addEventListener('touchstart', ev => {
      const t = ev.touches[0]; drag = 0;
      sx = !small.matches || busy || ev.touches.length > 1 || t.clientX < 24 || t.clientX > innerWidth - 24 ? null : t.clientX; // 화면 끝은 브라우저의 뒤로 가기 몫
      sy = t.clientY; st = ev.timeStamp;
    }, { passive: true });
    stage.addEventListener('touchmove', ev => {
      if (sx === null) return;
      const dx = ev.touches[0].clientX - sx, dy = ev.touches[0].clientY - sy;
      if (!drag) {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sx = null; return; }
        if (Math.abs(dx) < 10) return;
        drag = 1; belt.classList.remove('go', 'rush', 'opening');
        const m = media(now + (dx < 0 ? 1 : -1)); if (m) play(m);
      }
      if (still) return;
      let p = -dx / (D + gap);
      if (now + p < 0 || now + p > last) p *= .25;
      lay(now + Math.max(-1, Math.min(1, p)));
    }, { passive: true });
    const lift = ev => {
      if (sx === null || !drag) { sx = null; return; }
      const dx = ev.changedTouches[0].clientX - sx, fast = Math.abs(dx) / Math.max(1, ev.timeStamp - st) > .35;
      const i = now + (Math.abs(dx) > D * .22 || (fast && Math.abs(dx) > 24) ? (dx < 0 ? 1 : -1) : 0);
      sx = null; skip = true; setTimeout(() => { skip = false; }, 350);
      go(i, { tail: true, force: true });
    };
    stage.addEventListener('touchend', lift, { passive: true });
    stage.addEventListener('touchcancel', lift, { passive: true });

    // 큰 화면의 처음: 포인터가 지나간 칸마다 작품이 하나씩 튀어 오른다
    const list = JSON.parse($('.more').textContent), pops = $('.pops'), name = document.createElement('p'), up = [];
    let turnOf = 0, lit = -1;
    name.className = 'pop-name';
    for (let c = 0; c < 6; c++) {
      const a = document.createElement('a');
      a.className = 'pop'; a.tabIndex = -1; a.append(new Image());
      pops.append(a); up.push({ a, t: 0 });
    }
    stage.append(name);
    const raise = (c, ms, quiet) => {
      const u = up[c]; clearTimeout(u.t);
      if (!u.a.classList.contains('up')) {
        const [slug, title, pic] = list[turnOf++ % list.length];
        u.a.href = `work/${slug}.html`; u.title = title; u.a.firstChild.src = pic; u.a.firstChild.alt = '';
        u.a.style.left = px(c * (col + gap));
        u.a.classList.add('up');
        const after = new Image(); after.src = list[(turnOf + 5) % list.length][2];
      }
      if (!quiet) { name.textContent = u.title; name.style.left = px(edge + c * (col + gap)); }
      if (ms) u.t = setTimeout(() => u.a.classList.remove('up'), ms);
    };
    const drop = () => { lit = -1; name.textContent = ''; up.forEach(u => { clearTimeout(u.t); u.a.classList.remove('up'); }); };
    if (matchMedia('(hover:hover)').matches) {
      list.slice(0, 8).forEach(w => { new Image().src = w[2]; });
      stage.addEventListener('pointermove', ev => {
        if (still || small.matches || ev.pointerType === 'touch') return;
        belt.style.setProperty('--mx', ((.5 - ev.clientX / vw) * 5).toFixed(2)); belt.style.setProperty('--my', ((.5 - ev.clientY / vh) * 5).toFixed(2));
        const c = now ? -1 : Math.floor((ev.clientX - edge + gap / 2) / (col + gap));
        const on = c >= 0 && c < 6 && ev.clientY > bar ? c : -1;
        if (on === lit) return;
        if (lit >= 0) { const l = lit; up[l].t = setTimeout(() => up[l].a.classList.remove('up'), 420); }
        lit = on;
        if (on >= 0) raise(on, 0); else name.textContent = '';
      });
      stage.addEventListener('pointerleave', () => { if (lit >= 0) drop(); });
    }

    // 스크롤 위치에 맞는 작품으로 넘긴다. 자리가 바뀔 때만 일한다
    const frame = o => {
      const y = scrollY;
      if (!small.matches) {
        let i = 0;
        edges.forEach((e, k) => { if (y >= e - vh * .35) i = k; });
        go(i, o);
      }
      top.classList.toggle('clear', y <= (small.matches ? 3 : end - vh + 1));
    };
    let queued = false;
    addEventListener('scroll', () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; frame({ quick: returned && performance.now() < 1500 }); });
    }, { passive: true });
    const again = () => { if (busy) return; measure(); belt.classList.remove('go'); lay(); frame({ quick: true }); };
    addEventListener('resize', () => { again(); drop(); });
    addEventListener('load', again, { once: true });
    if (document.fonts) document.fonts.ready.then(again);
    small.addEventListener('change', again);

    // 들어왔을 때 한 번: 폭만 열리고, 여섯 칸을 차례로 짚는다
    measure();
    stage.dataset.c = home.bg;
    let first = 0;
    if (small.matches && returned) { try { first = Math.min(+sessionStorage.getItem('deck') || 0, last); } catch {} }
    if (first) go(first, { quick: true }); else { lay(); words(); }
    frame({ quick: true });
    if (!now && !still && !document.hidden && !aim) {
      belt.classList.add('shut');
      says[0].parentNode.classList.add('hop');
      setTimeout(() => { belt.classList.add('opening'); belt.classList.remove('shut'); }, 120);
      setTimeout(() => belt.classList.remove('opening', 'shut'), 1500);
      if (!small.matches && matchMedia('(hover:hover)').matches) for (let c = 0; c < 6; c++) setTimeout(() => { if (!now && lit < 0) raise(c, 460, true); }, 850 + c * 125);
    }
    refresh = () => { if (seen) play(media(now)); if (still) drop(); };
    refresh();
    setTimeout(ready, 1200);

    // 첫 화면을 지나가면 영상을 멈추고 메뉴 바를 목록 색으로 돌린다
    watch([reel], on => {
      seen = on;
      const v = media(now), c = on ? says[now].dataset : home;
      if (on) play(v); else if (v.pause) v.pause();
      tint(top, c); theme.content = c.bg;
    }, '-64px 0px 0px');
    // 메뉴에 지금 있는 곳을 표시한다
    watch([$('#works'), $('#about')], (on, el) => mark($(`.top [data-at=${el.id}]`), on), '-35% 0px -64%');
  } else {
    const v = $('.hero video');
    try {
      const at = JSON.parse(sessionStorage.came || 'null'); sessionStorage.removeItem('came');
      const show = () => root.classList.remove('held');
      if (at && v && !returned) {
        v.parentNode.style.setProperty('--at', v.style.objectPosition || '50% 50%');
        if (at.pic) v.poster = at.pic;
        const seek = () => { v.addEventListener('seeked', show, { once: true }); v.currentTime = at.t % v.duration; };
        if (v.readyState) seek(); else v.addEventListener('loadedmetadata', seek, { once: true });
        setTimeout(show, 1500); // 영상이 늦으면 같은 장면의 정지 이미지로 기다린다
      } else show();
    } catch { root.classList.remove('held'); }
    let seen = true;
    refresh = () => { if (seen) play(v); };
    refresh();
    if (v) watch([v], on => { seen = on; if (on) play(v); else v.pause(); });
  }

  // 작품 목록: 분야로 좁히기
  const filters = $$('.filter button');
  filters.forEach(b => b.addEventListener('click', () => {
    filters.forEach(x => x.setAttribute('aria-pressed', x === b));
    $$('.year').forEach(y => {
      let any = false;
      $$('li', y).forEach(li => { const ok = !b.dataset.f || li.dataset.cat.split(' ').includes(b.dataset.f); li.hidden = !ok; any = any || ok; });
      y.hidden = !any;
    });
  }));

  // 작품 목록: 가리킨 작품 하나만 남기고 그 이미지를 연다
  const peek = $('.peek');
  if (peek && matchMedia('(hover:hover)').matches) {
    const img = $('img', peek), years = $('.years');
    let x = 0, y = 0, tx = 0, ty = 0, run = false, timer;
    const move = () => {
      x += (tx - x) * (still ? 1 : .16); y += (ty - y) * (still ? 1 : .16);
      const s = peek.offsetWidth;
      peek.style.transform = `translate(${Math.min(innerWidth - s - 24, x + 36)}px,${Math.max(16, Math.min(innerHeight - s - 16, y - s / 2))}px)`;
      if (Math.abs(tx - x) + Math.abs(ty - y) > .5) requestAnimationFrame(move); else run = false;
    };
    const kick = () => { if (!run) { run = true; requestAnimationFrame(move); } };
    const close = () => { clearTimeout(timer); peek.classList.toggle('on', false); };
    years.addEventListener('pointermove', ev => { tx = ev.clientX; ty = ev.clientY; kick(); });
    years.addEventListener('pointerover', ev => {
      const a = ev.target.closest('a'); clearTimeout(timer);
      if (!a || !a.dataset.pic) return close();
      if (!peek.classList.contains('on')) { x = tx = ev.clientX; y = ty = ev.clientY; }
      timer = setTimeout(() => { img.src = a.dataset.pic; peek.classList.add('on'); kick(); }, 60);
    });
    years.addEventListener('pointerleave', close);
  }

  // 전체 영상: 웹에 올렸을 때는 페이지 안에서, 파일로 열었을 때는 유튜브에서 재생
  $$('[data-yt]').forEach(a => a.addEventListener('click', ev => {
    const hero = $('.hero');
    if (!hero || !location.protocol.startsWith('http') || /claude/.test(location.hostname) || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
    ev.preventDefault();
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${a.dataset.yt}?autoplay=1&rel=0`;
    f.title = `${document.title} 영상`;
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    hero.replaceChildren(f);
    hero.classList.add('playing');
    hero.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'center' });
    f.focus();
  }));
})();
