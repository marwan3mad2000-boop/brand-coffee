# AGENTS.md

ملاحظات لأي agent (أو إنسان) هيشتغل على الريبو ده بعد كده.

## شغّل الأول

```bash
npm install
npm start            # http://localhost:3000
```

Node ≥ 22.5 مطلوب. الداتابيز `data/habba.db` بتتعمل لوحدها أول تشغيل — امسحها لو عايز تعيد الزرع.

## قواعد الكود

- **مفيش build step ومفيش framework.** الصفحة HTML واحد + CSS واحد + JS عادي. لو ضفت مكتبة، اكتب السبب في PR.
- **الأرقام والفلوس بتتحسب على السيرفر بس.** أي صنف أو سعر جاي من الفرونت لازم يتراجع في `db.createOrder`. متضيفش مسار بياخد السعر من الريكوست.
- **الـ HTML اللي بيتولد على السيرفر** في `lib/render.js` — أي نص جاي من الداتابيز لازم يعدي على `esc()`.
- **RTL أولاً.** أي عنصر جديد بيتظبط بـ logical properties (`inset-inline-*`, `margin-inline-*`, `border-inline-*`) مش `left/right`. الأرقام والكود والإنجليزي اللي جوه جملة عربية بيتحط عليها `dir="ltr"` وإلا هتتقلب.
- **الصور:** `width`/`height` مكتوبين في الـ HTML دايماً. الصور اللي تحت الهيرو `loading="lazy"`. لو ضفت صورة جديدة حطها WebP في `public/assets/img`.
- **الأنيميشن:** transform/opacity بس، من غير layout thrash. أي حركة جديدة لازم تتوقف مع `prefers-reduced-motion`.

## الأصول (الصور واللابل)

الصور مش من stock — مولّدة للبراند ومعالَجة بـ Python:

1. `python3 scripts/render-labels.py` — بيرندر لابل الكيس (Chrome + الخطوط المحلية، تشكيل عربي صح).
2. `python3 scripts/build-assets.py` — بيقصّ، بيلوّن نسخ التحميص، بيلزق اللابل، ويصدّر WebP.

لو غيّرت اسم البراند أو التحميصات، عدّل الاتنين وريلّد من الأول. متعدّلش صور `public/assets/img` بإيدك — هتتكتب فوقها.

## الاختبار

```bash
curl -s localhost:3000/api/health
curl -s -X POST localhost:3000/api/orders -H 'Content-Type: application/json' \
  -d '{"name":"تست","phone":"01012345678","area":"٦ أكتوبر","address":"شارع النخيل 12","items":[{"id":"mid-250","qty":1}]}'
```

السكرين شوتس: `node scripts/shoot.js` (محتاج السيرفر شغال + `puppeteer-core`). راجع ١٤٤٠ و٣٩٠ قبل أي push، وتأكد إن `scrollWidth === innerWidth` على الموبايل.

## حاجات متكسرهاش

- الهيرو sticky: `.hero` بارتفاع ٣٠٠vh و`.hero__stage` بـ `position: sticky`. لو غيّرت الارتفاع، عدّل حساب التقدم في `hero.js`.
- صورة الكيس في الهيرو ارتفاعها بـ `vh` مش `%` — النسبة المئوية على `<img>` جوه flex/grid بتتحل غلط وبتخلي الصورة تطلع بحجمها الأصلي.
- `#appData` (JSON) هو مصدر بيانات الفرونت. لو غيّرت شكل المنتج في `lib/render.js`، غيّره هنا كمان.
