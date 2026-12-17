# فهرس وثائق rive-admin

> `docs/archive/` تقارير قديمة لجولات انتهت: **لا تعتمد عليها** لمعرفة الحالة الحالية.

| لمن | الملف | ما فيه |
|---|---|---|
| المالك | [OWNER_BRANCH_PROTECTION.md](OWNER_BRANCH_PROTECTION.md) | خطوات حماية الفرع `main` من الموبايل |
| مهندس جديد | [../README.md](../README.md)، [../ARCHITECTURE.md](../ARCHITECTURE.md)، [../CONTRIBUTING.md](../CONTRIBUTING.md) | التشغيل المحلي، الهيكل، قواعد المساهمة |
| مهندس جديد | [../e2e/README.md](../e2e/README.md) | اختبارات e2e ضد API وهمي يتحقق من العقد |
| عند النشر | [SECURITY_HEADERS.md](SECURITY_HEADERS.md) | ترويسات الأمان وCSP: راجعها قبل أي نشر |
| الأمان | [APP_LOCK.md](APP_LOCK.md) | قفل التطبيق بالبصمة: غطاء للشاشة وليس تحكم وصول |
| مهندس جديد | [HANDOVER.md](HANDOVER.md) | نسخة تسليم قصيرة لهذا الريبو (الأصل في الباك إند) |
| صيانة | [CLEANUP_CANDIDATES.md](CLEANUP_CANDIDATES.md) | مرشّحو حذف لم يُؤكَّدوا بعد |

`npm run check:docs` يفشل عند رابط مكسور أو إشارة لملف `docs/...` غير موجود.
