/* Hero: scroll-scrubbed product art with falling beans and floating objects. */
(function () {
  'use strict';

  const hero = document.getElementById('hero');
  if (!hero) return;

  const stage = hero.querySelector('.hero__stage');
  const canvas = document.getElementById('heroCanvas');
  const bag = hero.querySelector('[data-hero-bag]');
  const line2 = hero.querySelector('[data-hero-line="2"]');
  const floats = Array.from(hero.querySelectorAll('[data-float]'));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const ctx = canvas.getContext('2d', { alpha: true });
  const sprites = {
    beanDark: '/assets/img/bean-dark.webp',
    beanMid: '/assets/img/bean-mid.webp',
    spoon: '/assets/img/spoon.webp',
    orange: '/assets/img/orange.webp',
    cardamom: '/assets/img/cardamom.webp',
    cherry: '/assets/img/cherry.webp',
  };

  const images = {};
  let loaded = 0;
  const total = Object.keys(sprites).length;

  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  let width = 0;
  let height = 0;
  let particles = [];
  let visible = true;
  let rafId = 0;
  let start = performance.now();

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function buildParticles() {
    const small = window.innerWidth < 720;
    const count = small ? 9 : 17;

    particles = [];
    for (let i = 0; i < count; i += 1) {
      const key = Math.random() > 0.45 ? 'beanDark' : 'beanMid';
      // keep the middle column clear for the product
      const edge = Math.random() < 0.5 ? rand(0.03, 0.26) : rand(0.74, 0.97);
      particles.push({
        key,
        x: edge,
        y0: Math.random(),
        size: rand(11, 21) * (small ? 0.85 : 1),
        speed: rand(0.014, 0.03),
        rot: rand(0, Math.PI * 2),
        spin: rand(-0.6, 0.6),
        alpha: rand(0.45, 0.82),
        sway: rand(0.008, 0.022),
        swayPhase: rand(0, Math.PI * 2),
        swaySpeed: rand(0.15, 0.4),
      });
    }
  }

  function resize() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function progress() {
    const rect = hero.getBoundingClientRect();
    const span = hero.offsetHeight - window.innerHeight;
    if (span <= 0) return 0;
    return Math.min(1, Math.max(0, -rect.top / span));
  }

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (v) => v * v * (3 - 2 * v);
  const segment = (p, from, to) => smooth(clamp((p - from) / (to - from), 0, 1));

  function draw(now) {
    const t = (now - start) / 1000;
    const p = progress();

    ctx.clearRect(0, 0, width, height);
    const boost = 1 + p * 1.6;

    for (const part of particles) {
      const img = images[part.key];
      if (!img) continue;
      const fall = (part.y0 + t * part.speed * boost) % 1.2;
      const y = fall * height - height * 0.1;
      const x = part.x * width + Math.sin(t * part.swaySpeed + part.swayPhase) * part.sway * width;
      const rot = part.rot + t * part.spin;
      const s = part.size;

      ctx.save();
      ctx.globalAlpha = part.alpha;
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.drawImage(img, -s / 2, -s / 2, s, s * (img.height / img.width));
      ctx.restore();
    }

    // product settles as the headline lands
    if (bag) {
      const e = segment(p, 0, 0.62);
      const scale = 0.93 + e * 0.09;
      const rot = -3.4 + e * 3.4;
      const lift = (1 - e) * 22 - p * 10;
      bag.style.transform = `translate3d(0, ${lift.toFixed(2)}px, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(2)}deg)`;
    }

    if (line2) {
      const e = segment(p, 0.05, 0.24);
      line2.style.transform = `translate3d(0, ${((1 - e) * 108).toFixed(2)}%, 0)`;
      line2.style.opacity = (0.08 + e * 0.92).toFixed(3);
    }

    floats.forEach((el, i) => {
      const drift = Math.sin(t * 0.6 + i * 1.7) * 10;
      const push = p * (i % 2 === 0 ? -1 : 1) * 26;
      el.style.transform = `translate3d(${drift.toFixed(1)}px, ${(drift * 0.6 - push).toFixed(1)}px, 0) rotate(${(drift * 0.35).toFixed(1)}deg)`;
    });
  }

  function loop(now) {
    draw(now);
    rafId = visible ? requestAnimationFrame(loop) : 0;
  }

  function startLoop() {
    if (!rafId) {
      start = performance.now() - 1200;
      rafId = requestAnimationFrame(loop);
    }
  }

  function stopLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  Object.entries(sprites).forEach(([key, src]) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      images[key] = img;
      loaded += 1;
      if (loaded === total && reduce) draw(performance.now());
    };
    img.onerror = () => {
      loaded += 1;
    };
    img.src = src;
  });

  resize();
  buildParticles();

  if (reduce) {
    draw(performance.now());
    window.addEventListener('resize', () => {
      resize();
      draw(performance.now());
    }, { passive: true });
    return;
  }

  const io = new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      if (visible) startLoop();
      else stopLoop();
    },
    { rootMargin: '120px' }
  );
  io.observe(hero);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (visible) startLoop();
  });

  let resizeTimer = 0;
  window.addEventListener(
    'resize',
    () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        resize();
        buildParticles();
      }, 160);
    },
    { passive: true }
  );

  startLoop();
})();
