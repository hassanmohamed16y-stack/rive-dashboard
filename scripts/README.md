# السكربتات (`scripts/`)

| الملف | يفعل | يشغّله | خطير؟ |
|---|---|---|---|
| `generate-contract.cjs` | يولّد `e2e/contract.json` من مصدر الباك إند (`npm run test:e2e:contract -- /path/to/rive-backend`) | مطوّر عند تغيّر عقد الـ API | لا (يكتب ملفًا محليًا) |
| `serve-dist.mjs` | يخدم `dist/` محليًا بنفس ترويسات وإعادة كتابة `vercel.json` لاختبار `e2e/security-headers.spec.ts` | مطوّر/e2e (انظر `docs/SECURITY_HEADERS.md`) | لا (loopback فقط) |
