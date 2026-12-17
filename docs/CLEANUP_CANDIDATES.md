# مرشّحو الحذف غير المؤكَّدين (rive-admin)

> knip وdepcheck يعطيان مرشّحين لا أحكامًا. آخر فحص: المرحلة 1، على `e0641a0`.

## حُذف (دليله في وصف الـ PR)
`public/favicon.svg` و`public/icons.svg`: بقايا قالب Vite، لا يذكرهما `index.html` ولا `manifest.webmanifest` ولا `sw.js` ولا الكود ولا الاختبارات.

## ليست ميتة (إيجابيات كاذبة: لا تُحذف)
| المرشّح | لماذا يبقى |
|---|---|
| `public/print.css`, `public/sw.js` | يُحمَّلان بالمسار (`exportUtils.ts` يضع رابط `/print.css`، و`sw.js` يُسجَّل عبر `src/pwa`) ويفحصهما `e2e/security-headers.spec.ts` |
| `scripts/serve-dist.mjs` | موثَّق في `docs/SECURITY_HEADERS.md` ويستعمله `e2e/security-headers.spec.ts` |
| `e2e-live/*` | يشغّله `rive-backend/deploy/live-check.sh` (عبر ريبو آخر؛ لا يُشغَّل في CI هنا) |
| `tailwindcss` (dependency) | `src/index.css` يبدأ بـ `@import "tailwindcss"` |

## مرشّحون غير مؤكَّدين
| المرشّح | سبب الشك | ما ينقص |
|---|---|---|
| 101 export و25 type غير مستورَدة (أغلبها في `e2e/fixtures.ts` و`src/api`) | ضجيج أداة؛ سحبها جماعيًا خطر بلا فائدة | تُسحب فقط عند تعديل الملف لسبب آخر |
| `@eslint/js` | `eslint.config.js` يستورده وهو غير مُدرج في `package.json` (يعمل بالرفع hoisting من eslint) | إضافته تغيّر `package-lock.json`؛ تُنفَّذ في جولة مستقلة |
