# دليل المساهمة (CONTRIBUTING.md) — Rive Admin

أهلاً بك في فريق تطوير **Rive Admin**! هذا الدليل موجه لجميع المطورين الجدد والحاليين لضمان جودة الكود واتباع أعلى المعايير المتبعة بالمشروع.

---

## 📋 جدول المحتويات
1. [أسلوب كتابة الكود (Code Style & Standards)](#1-أسلوب-كتابة-الكود-code-style--standards)
2. [تسمية الفروع (Branch Naming)](#2-تسمية-الفروع-branch-naming)
3. [رسائل الـ Commit (Commit Message Conventions)](#3-رسائل-الـ-commit-commit-message-conventions)
4. [خطوات فتح ومراجعة الـ Pull Requests](#4-خطوات-فتح-ومراجعة-الـ-pull-requests)
5. [الفحوصات الواجب تشغيلها قبل الـ PR](#5-الفحوصات-الواجب-تشغيلها-قبل-الـ-pr)

---

## 1. أسلوب كتابة الكود (Code Style & Standards)

### ⚛️ مكونات React والـ Hooks
- أكتب المكونات باستخدام **Functional Components** مع **TypeScript interfaces/types** الصريحة لـ `props`.
- استخدم الـ Hooks القياسية (`useState`, `useEffect`, `useMemo`, `useCallback`) بحرص مع تجنب الاستدعاءات غير الضرورية داخل الـ Effects لتفادي إعادات الرندر الزائدة (Cascading Renders).
- ضع السياقات العامة (Contexts) والمكونات المشتركة بالمجلدات الخاصة بها (`src/context/` و `src/components/`).

### 🎨 التنسيق بـ Tailwind CSS v4
- نعتمد على **Tailwind CSS v4** والتصميم الفاخر المعتمد لبراند Rive (`ivory`, `charcoal`, `gold`, `sage`, `burgundy`).
- استخدم الفئات الثابتة الموحدة بالمشروع مثل (`btn-primary`, `btn-secondary`, `bg-surface`).
- تجنب كتابة أسطر CSS خارجية جافة في ملفات منفصلة، واعتمد بدلاً من ذلك على فئات Tailwind وأصناف الثيم المحددة في `src/index.css`.

### 🛡️ سلامة الأنواع (TypeScript Strictness)
- تجنب تماماً استخدام `any` إلا في أضيق الحدود وعلاجات الأخطاء الاستثنائية، ويفضل دائماً تعريف الأنواع بـ `interface` أو `type`.
- تأكد من التعامل مع القيم الفارغة أو غير المعرفة (`null` / `undefined`) بأمان أثناء القراءة من API.

---

## 2. تسمية الفروع (Branch Naming)

يرجى إنشاء فرع جديد لكل مهمة بناءً على نوع التعديل، مع اتباع الصيغة التالية:

- **اللميزات الجديدة:** `feature/short-description` (مثال: `feature/export-excel-reports`)
- **إصلاح الأخطاء:** `fix/short-description` (مثال: `fix/refund-status-badge`)
- **التوثيق:** `docs/short-description` (مثال: `docs/update-setup-guide`)
- **إعادة بناء كود بدون تغيير المنطق:** `refactor/short-description` (مثال: `refactor/orders-api-client`)

---

## 3. رسائل الـ Commit (Commit Message Conventions)

نتبع نظام **Conventional Commits** لضمان وضوح تاريخ التعديلات:

### الصيغة:
```text
<type>: <short imperative summary>

[optional body]
```

### الأنواع المسموح بها (`<type>`):
- `feat`: إضافة ميزة جديدة للمستخدم أو اللوحة.
- `fix`: إصلاح مشكلة أو خلل في الواجهة أو المنطق.
- `docs`: إضافة أو تعديل في التوثيق والملفات الشارحة.
- `style`: تعديلات شكلية لا تؤثر على الكود (مسافات، فاصلة منقوطة، إلخ).
- `refactor`: تحسين الكود دون تغيير السلوك الملاحظ.
- `chore`: تحديث الحزم، إعدادات التجميع، أو ملفات البناء.

### مثال:
```text
feat: add operational expenses manager tab in payments page

Allows admin to record ad spend and shipping costs for net profit breakdown.
```

---

## 4. خطوات فتح ومراجعة الـ Pull Requests

1. **إنشاء الفرع:** أنشئ فرعاً جديداً من فرع `main` المحدث:
   ```bash
   git checkout main
   git pull origin main
   git checkout -b feature/my-new-feature
   ```
2. **تطبيق التعديلات:** قم بتطبيق تعديلاتك واحرص على عدم تغيير المنطق الوظيفي القائم بدون مناقشة أولاً.
3. **الفحص المحلي:** شغّل الفحوصات والتأكد من التجميع الناجح خلو الكود من أي خطأ (انظر البند 5).
4. **فتح الـ Pull Request:**
   - افتح الـ PR باتجاه فرع `main`.
   - أكتب عنواناً وموجزاً يوضح الهدف والتغيرات المنجزة.
   - اذكر حالة التنفيذ واعرض أي لقطات شاشة إن وجدت.
5. **المراجعة:** انتظر المراجعة اليدوية والتأكيد ولا تقم بالدمج الذاتي (`Self-merge`) إطلاقاً بدون موافقة المراجع المعتمد.

---

## 5. الفحوصات الواجب تشغيلها قبل الـ PR

قبل أن ترفع الـ Pull Request، يجب عليك تشغيل الأمرين التاليين والتأكد من نجاحهما تماماً دون أي أخطاء:

```bash
# 1. فحص جودة الكود
npm run lint

# 2. فحص TypeScript والتجميع الخالي من الأخطاء
npm run build

# أو فحص الجودة والأنواع والاختبارات دفعة واحدة (نفس أوامر CI: lint ثم tsc ثم vitest)
npm run check
```

### التنسيق (Prettier)
الكود منسَّق بـ Prettier (اقتباس مزدوج، عرض 120، فاصلة أخيرة، LF): `npm run format` للإصلاح و`npm run format:check` للفحص. الـ commit الذي أعاد تنسيق كل الكود مسجَّل في `.git-blame-ignore-revs`؛ لكي يتجاوزه `git blame` شغّل مرة واحدة:

```bash
git config blame.ignoreRevsFile .git-blame-ignore-revs
```

إذا ظهرت أي أخطاء أثناء البناء، يجب معالجتها أولاً قبل إرسال طلب التغيير.
