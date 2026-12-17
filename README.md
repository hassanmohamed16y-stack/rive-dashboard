# Rive Admin Dashboard (لوحة تحكم ريف)

لوحة تحكم إدارية شاملة ومتقدمة لمتجر **ريف (Rive Store)** مبنية باستخدام أحدث تقنيات الويب (React 19, TypeScript, Vite, Tailwind CSS v4).

---

## 📋 جدول المحتويات
1. [نظرة عامة والعلاقة مع الباك إند](#-نظرة-عامة-والعلاقة-مع-الباك-إند)
2. [التقنيات المستخدمة والإصدارات](#-التقنيات-المستخدمة-والإصدارات)
3. [خطوات التشغيل المحلي (Local Setup)](#-خطوات-التشغيل-المحلي-local-setup)
4. [متغيرات البيئة (Environment Variables)](#-متغيرات-البيئة-environment-variables)
5. [بنية المجلدات (Folder Structure)](#-بنية-المجلدات-folder-structure)
6. [الأوامر المتاحة والفحوصات](#-الأوامر-المتاحة-والفحوصات)
7. [عملية النشر (Deployment)](#-عملية-النشر-deployment)
8. [تكامل الباك إند وتوثيق OpenAPI/Swagger](#-تكامل-الباك-إند-وتوثيق-openapiswagger)
9. [روابط مهمة](#-روابط-مهمة)

---

## 🌟 نظرة عامة والعلاقة مع الباك إند

تُعد لوحة **Rive Admin** الواجهة الأمامية الإدارية الخاصة بـ **Rive Store**، حيث تتيح لفريق الإدارة، المبيعات، والمخزون متابعة وإدارة كافة العمليات اليومية.

### العلاقة بين المستودعين (`rive-admin` ↔ `rive-backend`):
- **`rive-admin` (هذا المستودع):** واجهة مستخدم إدارية (Single Page Application - SPA) متصلة بخدمات الباك إند عبر طلبات REST API.
- **`rive-backend` (المستودع الخاص بالخدمات الخلفية):** خادم خفي مجمّع باستخدام **NestJS** و **Prisma ORM** مع قاعدة بيانات **PostgreSQL** (مستضافة على Neon) وبوابة دفع **Stripe**.
- **آلية الاتصال:** يتم الاتصال بين الواجهة والباك إند عبر مسارات REST API الموثقة، مع اعتماد توكنات **JWT Bearer Tokens** الممررة في رؤوس طلبات HTTP (`Authorization: Bearer <token>`).

---

## 🛠 التقنيات المستخدمة والإصدارات

| التقنية / المكتبة | الإصدار | الوصف / الاستخدام |
| :--- | :--- | :--- |
| **React** | `^19.3.1` | مكتبة لبناء واجهات المستخدم التفاعلية |
| **TypeScript** | `~6.0.2` | نظام الأنواع لمنع أخطاء البرمجة ولضمان سلامة البيانات |
| **Vite** | `^8.4.0` | أداة التجميع والتطوير السريع (Bundler & Dev Server) |
| **Tailwind CSS** | `^4.3.3` | إطار عمل للتنسيق والتصميم باستعمال `@tailwindcss/vite` |
| **Axios** | `^1.21.1` | العميل الموحد لطلبات الـ HTTP والـ Interceptors |
| **React Router** | `^7.18.3` | إدارة المسارات والتحويل داخل اللوحة (SPA Routing) |
| **React i18next** | `^17.0.13` | دعم اللغة العربية والإنجليزية والتنقل الفوري بينهما |
| **Lucide React** | `^1.84.0` | مكتبة الأيقونات المتوافقة مع التصميم |
| **ESLint** | `^9.39.5` | أداة فحص جودة الكود (`npm run lint`) |

---

## 🚀 خطوات التشغيل المحلي (Local Setup)

اتبع الخطوات التالية لتشغيل المشروع من الصفر على جهازك المحلي:

### 1. المتطلبات الأساسية
- **Node.js**: إصدار `18.0.0` أو أعلى (يُفضل الإصدار المستقر LTS).
- **npm**: إصدار `9.0.0` أو أعلى.

### 2. استคลون المستودع وثبّت الاعتمادات
```bash
git clone https://github.com/hassanmohamed16y-stack/rive-dashboard.git
cd rive-dashboard
npm install
```

### 3. إعداد متغيرات البيئة
قم بإنشاء ملف `.env` في المجلد الرئيسي واستنسخ المتغيرات من `.env.example`:
```bash
cp .env.example .env
```

قم بتعيين عنوان الباك إند المحلي أو السحابي داخل ملف `.env`:
```env
VITE_API_URL=http://localhost:3000
VITE_LOGIN_ENDPOINT=/api/admin/login
```

### 4. تشغيل خادم التطوير
```bash
npm run dev
```
افتح المتصفح على العنوان الظاهر في أداة Vite (غالباً `http://localhost:5173`).

---

## 🔑 متغيرات البيئة (Environment Variables)

جميع متغيرات بيئة Vite يجب أن تبدأ بـ `VITE_`. القائمة الكاملة في `.env.example` (يقرأ الكود حاليًا: `VITE_API_URL` و`VITE_LOGIN_ENDPOINT` و`VITE_ORDERS_ENDPOINT` و`VITE_COUPONS_ENDPOINT` و`VITE_SETTINGS_ENDPOINT` و`VITE_CHANGE_PASSWORD_ENDPOINT` و`VITE_ALERTS_ENDPOINT` و`VITE_HEALTH_ENDPOINT` و`VITE_CSP_EXTRA_IMG_ORIGINS`؛ `VITE_PRODUCTS_ENDPOINT` و`VITE_CUSTOMER_EMAIL_ENDPOINT` في `.env.example` لا يقرؤهما أي كود):

| اسم المتغير | الوصف | مثال للقيم | إجباري؟ |
| :--- | :--- | :--- | :--- |
| `VITE_API_URL` | الرابط الرئيسي لخادم الباك إند (`rive-backend`) | `https://api.example.com` أو `http://localhost:3000` | **نعم** |
| `VITE_LOGIN_ENDPOINT` | مسار API الخاص بتسجيل دخول الأدمن | `/api/admin/login` | **اختر اختياري** (يُستخدم الافتراضي إذا لزم) |

---

## 📁 بنية المجلدات (Folder Structure)

```text
rive-dashboard/
├── public/                 # الملفات الثابتة والأيقونات العامة
├── src/                    # الشفرة المصدرية للتطبيق
│   ├── api/                # عملاء REST API والخدمات الموزعة لكل وحدة (Orders, Products, Customers, Alerts, etc.)
│   ├── assets/             # الصور والرموز الجرافيكية المستوردة في الكود
│   ├── components/         # المكونات المعاد استخدامها (Modals, Badges, Tables, Toast, Layout)
│   ├── config/             # إعدادات الشحن وتكوينات النظام Throttling/Carriers
│   ├── context/            # سياقات الحالة (RoleContext للـ RBAC, ThemeContext, OrdersNotificationContext)
│   ├── i18n/               # ترجمات الواجهة (العربية والإنجليزية) بإدارة react-i18next
│   ├── pages/              # صفحات اللوحة الرئيسية (Stats, Orders, OrderDetail, Products, Customers, Payments, etc.)
│   ├── pwa/                # تسجيل service worker وتثبيت التطبيق
│   ├── security/           # سياسة CSP والترويسات (`csp.ts`)
│   ├── utils/              # أدوات مساعدة (Auth tokens, Customer tier calculations, Export utilities)
│   ├── App.tsx             # المكون الرئيسي وإعدادات المسارات
│   ├── index.css           # تعريف الثيم والتصميم المركزي عبر Tailwind CSS v4 `@theme`
│   └── main.tsx            # نقطة انطلاق التطبيق ورندر React
├── .env.example            # نموذج متغيرات البيئة الشارحة
├── .gitignore              # المجلدات والملفات المستبعدة من Git
├── ARCHITECTURE.md         # الشرح المعماري للبيانات والتكامل
├── CONTRIBUTING.md         # دليل المساهمة وإرشادات الكود للبرمجين الجدد
├── docs/INDEX.md           # فهرس التوثيق (ابدأ منه)
├── package.json            # الاعتمادات وأوامر التشغيل
├── tsconfig.json           # إعدادات TypeScript
└── vite.config.ts          # إعدادات أداة التجميع Vite و Tailwind plugin
```

---

## 🧪 الأوامر المتاحة والفحوصات

| الأمر | الوصف |
| :--- | :--- |
| `npm run dev` | تشغيل خادم التطوير المحلي مع خاصية التحديث الفوري (Hot Module Replacement) |
| `npm run build` | فحص TypeScript وتجميع كود الإنتاج في مجلد `dist/` |
| `npm run lint` | تشغيل فحص جودة الكود عبر ESLint |
| `npm run preview` | معاينة نسخة الإنتاج المبنية محلياً |

---

## 🚢 عملية النشر (Deployment)

### النشر على منصة Railway / Vercel / Netlify
1. قم بربط مستودع GitHub الخاص بـ `rive-admin` بإنشاء مشروع جديد على المنصة.
2. حدد أداة التجميع: `Vite` (أو خيار Static Site / Node Build).
3. اضبط **Build Command**: `npm run build`.
4. اضبط **Output Directory**: `dist`.
5. قم بإضافة متغيرات البيئة بصفحة إعدادات المشروع (Environment Variables):
   - `VITE_API_URL`: رابط الباك إند الحي على Railway (مثال: `https://api.example.com`).
   - `VITE_LOGIN_ENDPOINT`: `/api/admin/login`.
6. قم بتأكيد التغييرات وسيتم التجميع والنشر التلقائي فور كل Push فرعي أو دمج مع فرع `main`.

---

## 📄 تكامل الباك إند وتوثيق OpenAPI/Swagger

لأي مبرمج جديد ينضم للعمل على `rive-backend` أو يتكامل مع `rive-admin`:
- **توثيق الباك إند:** يتطلب الباك إند تفعيل `@nestjs/swagger` لتقديم توثيق Swagger تفاعلي على المسار `/api/docs`.
- **المعايير المتوقعة في استجابات الباك إند:**
  - `GET /api/orders`: إرجاع كائن `{ orders: Order[], total: number, page: number }`.
  - `POST /api/admin/login`: إرجاع كائن `{ token: string, user: { id, email, role } }`.
  - حالات الخطأ (HTTP 401): معالجة فورية وتلقائية في `src/api/apiClient.ts` لتسجيل الخروج وإعادة التوجيه لصفحة تسجيل الدخول.

---

## 🔗 روابط مهمة

- **مستودع الباك إند المرتبط:** `rive-api` (خادم NestJS)
