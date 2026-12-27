'use strict';

const fs = require('fs');
const path = require('path');

const VIEW = path.join(__dirname, '..', 'views', 'index.html');

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function roastTabs(roasts, activeId) {
  return roasts
    .map((r, i) => {
      const active = r.id === activeId;
      return `            <button class="roast-tab" role="tab" id="tab-${esc(r.id)}" data-roast="${esc(r.id)}"
              aria-selected="${active}" aria-controls="roastPanel" tabindex="${active ? 0 : -1}">
              <span class="roast-tab__num">${String(i + 1).padStart(2, '0')}</span>
              <span>
                <span class="roast-tab__name">${esc(r.name_ar)}</span>
                <span class="roast-tab__level">${esc(r.level_ar)}</span>
              </span>
              <span class="roast-tab__notes">${esc(r.notes.slice(0, 2).join(' · '))}</span>
            </button>`;
    })
    .join('\n');
}

function productCards(products) {
  return products
    .map(
      (p) => `        <article class="card" data-product="${esc(p.id)}">
          <div class="card__media">
            <span class="card__tag">${esc(p.level_ar)}</span>
            <img src="/assets/img/${esc(p.image)}" width="479" height="1000"
                 alt="كيس بن ${esc(p.name_ar)} ${esc(p.weight_g)} جم" loading="lazy" decoding="async">
          </div>
          <div class="card__body">
            <h3 class="card__name">${esc(p.name_ar)}</h3>
            <p class="card__meta">${esc(p.weight_g)} جم · ${esc(p.notes.join(' · '))}</p>
            <div class="card__foot">
              <span class="card__price">${esc(p.price)} <small>ج</small></span>
              <button class="add-btn" type="button" data-add="${esc(p.id)}">ضيف للسلة</button>
            </div>
          </div>
        </article>`
    )
    .join('\n');
}

function jsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function page({ products, roasts, config }) {
  const active = roasts[0];
  const activeProduct = products.find((p) => p.roast_id === active.id && p.weight_g === 250) || products[0];

  const data = {
    products: products.map((p) => ({
      id: p.id, roastId: p.roast_id, name: p.name_ar, weight: p.weight_g,
      price: p.price, image: p.image, level: p.level_ar,
    })),
    roasts: roasts.map((r) => ({
      id: r.id, name: r.name_ar, level: r.level_ar, notes: r.notes, desc: r.desc_ar,
      acidity: r.acidity, body: r.body, sweetness: r.sweetness, image: r.image,
    })),
    config,
  };

  let html = fs.readFileSync(VIEW, 'utf8');

  const tokens = {
    '{{ROAST_TABS}}': roastTabs(roasts, active.id),
    '{{ROAST_LEVEL}}': esc(active.level_ar),
    '{{ROAST_IMG}}': esc(active.image),
    '{{ROAST_NAME}}': esc(active.name_ar),
    '{{ROAST_NOTES}}': active.notes.map((n) => `<span class="chip">${esc(n)}</span>`).join(''),
    '{{ROAST_DESC}}': esc(active.desc_ar),
    '{{ROAST_ACIDITY}}': esc(active.acidity),
    '{{ROAST_BODY}}': esc(active.body),
    '{{ROAST_SWEET}}': esc(active.sweetness),
    '{{ROAST_PRICE}}': esc(activeProduct.price),
    '{{ROAST_PRODUCT}}': esc(activeProduct.id),
    '{{PRODUCTS}}': productCards(products),
    '{{DATA_JSON}}': jsonForScript(data),
  };

  for (const [token, value] of Object.entries(tokens)) {
    html = html.split(token).join(value);
  }
  return html;
}

module.exports = { page, esc };
