/* HABBA — cart, roast picker, order tracking. */
(function () {
  'use strict';

  const dataEl = document.getElementById('appData');
  if (!dataEl) return;

  let data;
  try {
    data = JSON.parse(dataEl.textContent);
  } catch (err) {
    return;
  }

  const products = new Map(data.products.map((p) => [p.id, p]));
  const roasts = new Map(data.roasts.map((r) => [r.id, r]));
  const config = data.config || { deliveryFee: 35, freeOver: 800, areas: [] };
  const STORE = 'habba-cart-v1';
  const money = (n) => Number(n).toLocaleString('en-US');

  /* ---------- cart state ---------- */

  let cart = {};
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
    Object.entries(saved).forEach(([id, qty]) => {
      if (products.has(id) && Number(qty) > 0) cart[id] = Math.min(10, Number(qty));
    });
  } catch (err) {
    cart = {};
  }

  function save() {
    try {
      localStorage.setItem(STORE, JSON.stringify(cart));
    } catch (err) {
      /* storage can be full or blocked; the cart still works for this page view */
    }
  }

  function count() {
    return Object.values(cart).reduce((a, b) => a + b, 0);
  }

  function subtotal() {
    return Object.entries(cart).reduce((sum, [id, qty]) => {
      const p = products.get(id);
      return p ? sum + p.price * qty : sum;
    }, 0);
  }

  const cartCount = document.getElementById('cartCount');
  const drawer = document.getElementById('drawer');
  const drawerBody = document.getElementById('drawerBody');
  const drawerFoot = document.getElementById('drawerFoot');
  const backdrop = document.getElementById('backdrop');

  function paintCount() {
    const n = count();
    cartCount.textContent = String(n);
    cartCount.classList.remove('is-bump');
    void cartCount.offsetWidth;
    cartCount.classList.add('is-bump');
  }

  /* ---------- drawer ---------- */

  let lastFocus = null;

  function openDrawer() {
    lastFocus = document.activeElement;
    drawer.classList.add('is-open');
    drawer.setAttribute('aria-hidden', 'false');
    backdrop.classList.add('is-on');
    document.body.classList.add('is-locked');
    renderCart();
    const first = drawer.querySelector('button, input, select, textarea, a');
    if (first) first.focus({ preventScroll: true });
  }

  function closeDrawer() {
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    backdrop.classList.remove('is-on');
    document.body.classList.remove('is-locked');
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }

  document.getElementById('cartOpen').addEventListener('click', openDrawer);
  document.getElementById('cartClose').addEventListener('click', closeDrawer);
  backdrop.addEventListener('click', closeDrawer);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) closeDrawer();
  });

  function lineItem(id, qty) {
    const p = products.get(id);
    if (!p) return '';
    return `<div class="line-item" data-line="${p.id}">
      <img src="/assets/img/${p.image}" alt="" width="58" height="58" loading="lazy">
      <div>
        <div class="line-item__name">${p.name}</div>
        <div class="line-item__meta">${p.weight} جم · ${p.level}</div>
        <div class="qty" style="margin-top:8px">
          <button type="button" data-step="-1" data-id="${p.id}" aria-label="قلل الكمية">−</button>
          <span aria-live="polite">${qty}</span>
          <button type="button" data-step="1" data-id="${p.id}" aria-label="زود الكمية">+</button>
        </div>
      </div>
      <div class="line-item__right">
        <span class="line-item__price">${money(p.price * qty)} ج</span>
        <button class="remove" type="button" data-remove="${p.id}">شيل</button>
      </div>
    </div>`;
  }

  function renderCart() {
    const ids = Object.keys(cart);
    if (ids.length === 0) {
      drawerBody.innerHTML = `<div class="empty">
        <svg class="empty__mark" viewBox="0 0 32 32" aria-hidden="true">
          <ellipse cx="16" cy="16" rx="9.4" ry="13" fill="none" stroke="currentColor" stroke-width="1.4" transform="rotate(24 16 16)"/>
        </svg>
        <p>السلة فاضية لسه.</p>
        <a class="btn btn--sm" href="#shop" id="emptyShop" style="margin-top:14px">شوف المتجر</a>
      </div>`;
      drawerFoot.hidden = true;
      const link = document.getElementById('emptyShop');
      if (link) link.addEventListener('click', closeDrawer);
      return;
    }

    drawerBody.innerHTML = ids.map((id) => lineItem(id, cart[id])).join('');

    const sub = subtotal();
    const delivery = sub >= config.freeOver ? 0 : config.deliveryFee;
    const total = sub + delivery;

    drawerFoot.hidden = false;
    drawerFoot.innerHTML = `
      <div class="totals">
        <div class="totals__row"><span>المجموع الفرعي</span><span>${money(sub)} ج</span></div>
        <div class="totals__row"><span>التوصيل</span><span>${delivery === 0 ? 'ببلاش' : money(delivery) + ' ج'}</span></div>
        <div class="totals__row totals__row--total"><span>الإجمالي</span><b>${money(total)} ج</b></div>
      </div>
      <form class="checkout" id="checkoutForm" autocomplete="on">
        <div class="checkout__grid">
          <label class="field"><span>الاسم</span><input name="name" required autocomplete="name" placeholder="اسمك"></label>
          <label class="field"><span>الموبايل</span><input name="phone" required inputmode="numeric" autocomplete="tel" placeholder="01xxxxxxxxx" maxlength="14"></label>
        </div>
        <label class="field"><span>المنطقة</span>
          <select name="area" required>
            ${config.areas.map((a) => `<option value="${a}">${a}</option>`).join('')}
          </select>
        </label>
        <label class="field"><span>العنوان</span><input name="address" required autocomplete="street-address" placeholder="الشارع، رقم العمارة، الدور"></label>
        <label class="field"><span>ملاحظات (اختياري)</span><textarea name="notes" rows="2" placeholder="مثلاً: اتصل قبل ما توصل"></textarea></label>
        <p class="form-error" id="formError" role="alert"></p>
        <button class="btn" type="submit" id="submitOrder">أكد الأوردر · ${money(total)} ج</button>
        <p style="font-size:11.5px;color:var(--muted);text-align:center;margin:2px 0 0">الدفع عند الاستلام. الأوردر ده تجريبي ومش هيتشحن.</p>
      </form>`;

    document.getElementById('checkoutForm').addEventListener('submit', submitOrder);
  }

  function changeQty(id, delta) {
    if (!cart[id]) return;
    cart[id] = Math.max(0, Math.min(10, cart[id] + delta));
    if (cart[id] === 0) delete cart[id];
    save();
    paintCount();
    renderCart();
  }

  drawerBody.addEventListener('click', (e) => {
    const stepBtn = e.target.closest('[data-step]');
    if (stepBtn) {
      changeQty(stepBtn.dataset.id, Number(stepBtn.dataset.step));
      return;
    }
    const removeBtn = e.target.closest('[data-remove]');
    if (removeBtn) {
      delete cart[removeBtn.dataset.remove];
      save();
      paintCount();
      renderCart();
    }
  });

  function addToCart(id, button) {
    if (!products.has(id)) return;
    cart[id] = Math.min(10, (cart[id] || 0) + 1);
    save();
    paintCount();
    if (drawer.classList.contains('is-open')) renderCart();
    if (button) {
      const original = button.textContent;
      button.textContent = 'اتضاف ✓';
      button.classList.add('is-added');
      setTimeout(() => {
        button.textContent = original;
        button.classList.remove('is-added');
      }, 1400);
    }
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-add]');
    if (btn) {
      addToCart(btn.dataset.add, btn);
    }
  });

  /* ---------- checkout ---------- */

  async function submitOrder(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const errorEl = document.getElementById('formError');
    const submit = document.getElementById('submitOrder');
    const payload = {
      name: form.name.value.trim(),
      phone: form.phone.value.trim(),
      area: form.area.value,
      address: form.address.value.trim(),
      notes: form.notes.value.trim(),
      items: Object.entries(cart).map(([id, qty]) => ({ id, qty })),
    };

    if (!/^01[0125]\d{8}$/.test(payload.phone.replace(/[\s-]/g, ''))) {
      errorEl.textContent = 'رقم الموبايل لازم يكون ١١ رقم ويبدأ بـ 010 أو 011 أو 012 أو 015.';
      form.phone.focus();
      return;
    }

    errorEl.textContent = '';
    submit.disabled = true;
    submit.textContent = 'بنأكد الأوردر…';

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'حصلت مشكلة، جرب تاني.');

      const order = body.order;
      cart = {};
      save();
      paintCount();
      showSuccess(order);
    } catch (err) {
      errorEl.textContent = err.message;
      submit.disabled = false;
      submit.textContent = 'أكد الأوردر';
    }
  }

  function showSuccess(order) {
    drawerFoot.hidden = true;
    drawerBody.innerHTML = `<div class="success">
      <p class="eyebrow" style="justify-content:center">الأوردر اتسجل</p>
      <div class="success__code">${order.code}</div>
      <p style="color:var(--muted);font-size:13.5px;margin:0">احتفظ بالكود ده عشان تتابع الأوردر.</p>
      <div class="success__steps">
        <div class="success__step is-done"><i class="success__dot"></i><span>اتسجل — ${money(order.total)} ج، دفع عند الاستلام</span></div>
        <div class="success__step"><i class="success__dot"></i><span>بيتحمّص ويتعبّى</span></div>
        <div class="success__step"><i class="success__dot"></i><span>في الطريق لـ ${order.items.length} صنف</span></div>
      </div>
      <button class="btn btn--ghost btn--sm" type="button" id="successClose" style="margin-top:22px">تمام</button>
    </div>`;
    const btn = document.getElementById('successClose');
    if (btn) btn.addEventListener('click', closeDrawer);
  }

  /* ---------- roast picker ---------- */

  const tabs = Array.from(document.querySelectorAll('.roast-tab'));
  const panel = document.getElementById('roastPanel');
  const bagImg = document.getElementById('pickerBag');

  function selectRoast(id, focus) {
    const roast = roasts.get(id);
    if (!roast) return;

    tabs.forEach((tab) => {
      const on = tab.dataset.roast === id;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
    });

    bagImg.classList.add('is-swapping');
    setTimeout(() => {
      bagImg.src = `/assets/img/${roast.image}`;
      bagImg.alt = `كيس بن ${roast.name}`;
      bagImg.classList.remove('is-swapping');
    }, 180);

    const set = (sel, fn, root) => {
      const el = (root || panel).querySelector(sel);
      if (el) fn(el);
    };

    // the roast level also shows in the badge on the photo, outside the panel
    set('[data-panel="level"]', (el) => { el.textContent = roast.level; }, document);
    set('[data-panel="notes"]', (el) => {
      el.innerHTML = roast.notes.map((n) => `<span class="chip">${n}</span>`).join('');
    });
    set('[data-panel="desc"]', (el) => { el.textContent = roast.desc; });
    set('[data-meter="acidity"]', (el) => { el.style.width = roast.acidity + '%'; });
    set('[data-meter="body"]', (el) => { el.style.width = roast.body + '%'; });
    set('[data-meter="sweetness"]', (el) => { el.style.width = roast.sweetness + '%'; });

    const product = data.products.find((p) => p.roastId === id && p.weight === 250);
    if (product) {
      set('[data-panel="price"]', (el) => {
        el.innerHTML = `${money(product.price)}<small>ج / ٢٥٠ جم</small>`;
      });
      set('[data-add]', (el) => { el.dataset.add = product.id; });
    }
  }

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectRoast(tab.dataset.roast));
    tab.addEventListener('keydown', (e) => {
      let next = null;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = (index + 1) % tabs.length;
      if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = (index - 1 + tabs.length) % tabs.length;
      if (next !== null) {
        e.preventDefault();
        selectRoast(tabs[next].dataset.roast, true);
      }
    });
  });

  /* ---------- tracking ---------- */

  const trackForm = document.getElementById('trackForm');
  const trackResult = document.getElementById('trackResult');
  const STATUS = {
    registered: 'اتسجل وبيتحمّص',
    roasting: 'بيتحمّص',
    out: 'في الطريق',
    delivered: 'وصل',
  };

  trackForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = trackForm.code.value.trim().toUpperCase();
    trackResult.textContent = 'بندور…';
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(code)}`);
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || 'مفيش أوردر بالكود ده.');
      const o = body.order;
      trackResult.innerHTML = `<strong>${o.code}</strong> — ${STATUS[o.status] || o.status} · ${money(o.total)} ج · ${o.items.length} صنف<br><span style="color:var(--muted);font-size:12.5px">اتعمل في ${new Date(o.createdAt).toLocaleString('ar-EG')}</span>`;
    } catch (err) {
      trackResult.textContent = err.message;
    }
  });

  /* ---------- chrome ---------- */

  const nav = document.getElementById('nav');
  const onScroll = () => nav.classList.toggle('is-stuck', window.scrollY > 24);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    },
    { rootMargin: '0px 0px -12% 0px', threshold: 0.08 }
  );
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

  document.getElementById('year').textContent = String(new Date().getFullYear());
  paintCount();
})();
