(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const body = document.body;
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  let still = store.get('still') ? store.get('still') === '1' : reduced.matches;

  // 다른 페이지에서 '작품 전체'나 '소개'로 들어오면 긴 스크롤 없이 그 자리에서 연다
  const aim = location.hash && document.getElementById(location.hash.slice(1));
  const nav = performance.getEntriesByType('navigation')[0];
  if (aim && !(nav && nav.type === 'back_forward')) {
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
  let refresh = () => $$('.hero video').forEach(play);

  const btn = $('.still');
  const label = () => { btn.textContent = still ? '움직임 켜기' : '움직임 끄기'; };
  btn.addEventListener('click', () => { still = !still; store.set('still', still ? '1' : '0'); label(); refresh(); });
  label();

  // 첫 화면: 스크롤하면 구멍이 점으로 닫혔다가 다음 작품으로 열린다
  const reel = $('.reel');
  if (reel) {
    const lens = $('.lens'), pane = $('.pane'), layers = [...pane.children], stops = $$('.stop'), dots = $$('.dots a'), top = $('.top');
    const home = { bg: stops[0].dataset.bg, ink: stops[0].dataset.ink };
    let now = -1, last = 0, entered = false, shown = 0;

    const paint = c => { body.style.setProperty('--bg', c.bg); body.style.setProperty('--ink', c.ink); };
    const go = i => {
      if (i === now) return;
      now = i;
      layers.forEach((l, k) => { l.classList.toggle('on', k === i); if (k !== i && l.pause) l.pause(); });
      dots.forEach((d, k) => k === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current'));
      const href = stops[i].dataset.href;
      href ? lens.setAttribute('href', href) : lens.removeAttribute('href');
      lens.style.cursor = href ? 'pointer' : 'default';
      play(layers[i]);
      const n = layers[i + 1];
      if (n && n.dataset && n.dataset.src && !n.src && !still) { n.preload = 'auto'; n.src = n.dataset.src; }
    };

    const frame = () => {
      const vh = innerHeight, y = scrollY;
      // 각 구간에서 고정된 글이 떠나는 중간 지점이 다음 작품과의 경계
      let i = 0, near = Infinity;
      stops.forEach((s, k) => {
        const r = s.getBoundingClientRect();
        if (r.top <= vh / 2) i = k;
        near = Math.min(near, k ? Math.abs(r.top - vh / 2) : Infinity);
      });
      go(i);
      const t = Math.min(1, near / (vh * .42));
      const eased = 1 - Math.pow(1 - t, 3);
      const open = still ? 1 : Math.max(.022, eased);
      lens.style.setProperty('--open', (open * shown).toFixed(4));
      const past = $('.index').getBoundingClientRect().top < vh * .55;
      paint(past ? home : stops[i].dataset);
      top.classList.toggle('away', y > last && y > vh * .5);
      last = y;
    };
    refresh = () => { play(layers[now]); frame(); };
    let queued = false;
    const ask = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; frame(); }); } };
    addEventListener('scroll', ask, { passive: true });
    addEventListener('resize', ask);

    // 들어왔을 때 한 번: 점에서 열린다
    if (still || document.hidden) { shown = 1; frame(); }
    else {
      const t0 = performance.now() + 250;
      const enter = t => {
        const p = Math.max(0, Math.min(1, (t - t0) / 1100));
        shown = .022 + .978 * (1 - Math.pow(1 - p, 4));
        frame();
        if (p < 1) requestAnimationFrame(enter);
      };
      requestAnimationFrame(enter);
      setTimeout(() => { shown = 1; frame(); }, 1600);
    }

    // 구멍 안을 들여다보는 느낌: 포인터 반대쪽으로 조금 움직인다
    if (matchMedia('(hover:hover)').matches) {
      $('.reel').addEventListener('pointermove', ev => {
        if (still) return;
        pane.style.transform = `translate(${(.5 - ev.clientX / innerWidth) * 6}%,${(.5 - ev.clientY / innerHeight) * 6}%)`;
      });
    }
  } else refresh();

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
    years.addEventListener('pointermove', ev => { tx = ev.clientX; ty = ev.clientY; kick(); });
    years.addEventListener('pointerover', ev => {
      const a = ev.target.closest('a'); clearTimeout(timer);
      if (!a || !a.dataset.pic) { peek.classList.remove('on'); return; }
      if (!peek.classList.contains('on')) { x = tx = ev.clientX; y = ty = ev.clientY; }
      timer = setTimeout(() => { img.src = a.dataset.pic; peek.classList.add('on'); kick(); }, 60);
    });
    years.addEventListener('pointerleave', () => { clearTimeout(timer); peek.classList.remove('on'); });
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
