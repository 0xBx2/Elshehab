# أكاديمية الشهاب — منصة كورسات كيمياء

منصة تعليمية للأستاذ محمد سامي شهاب: دروس فيديو، مذكرات PDF، امتحانات تُصحَّح آليًا، حسابات طلاب وأولياء أمور، محفظة، وأكواد اشتراك بدل بوابة دفع، مع لوحة تحكم كاملة.

**الموقع:** <https://shehabc.duckdns.org>

![الصفحة الرئيسية](docs/screenshots/home.png)

![الجدول الدوري في معمل الشهاب](docs/screenshots/lab-periodic-table.png)

---

# العربية

## نظرة عامة

- **Next.js 15** — App Router، JavaScript (بدون TypeScript).
- **Prisma + SQLite** — ملف قاعدة بيانات واحد.
- **RTL عربي**، ثيم داكن افتراضي وفاتح اختياري. الألوان في `app/theme.css`.
- بدون خدمات خارجية إلزامية: لا بوابة دفع، لا تخزين سحابي. البريد (SMTP) اختياري.
- الملفات المرفوعة (فيديو، PDF) على قرص السيرفر خارج المستودع.

## المميزات

**للطلاب**
- كورسات ودروس: فيديو، مذكرات PDF، أسئلة داخل الفيديو، ملاحظات ومفضلة.
- امتحانات: وقت محدد، محاولات محدودة، تصحيح تلقائي، نتيجة وتفصيل الأسئلة.
- واجبات، مخطط مذاكرة، إشعارات.
- محفظة: طلب شحن بإثبات تحويل (فودافون كاش / إنستاباي)، شراء حصص، استرداد.
- تفعيل أكواد اشتراك: سنة كاملة، كوتة حصص، أو كود درس.
- تأكيد بريد إلكتروني إلزامي قبل الاستخدام.

**لأولياء الأمور**
- حساب مرتبط بكود الطالب، متابعة التقدم والدرجات والمصاريف وتقارير دورية.

**معمل الشهاب** (متاح للزوار)
- الجدول الدوري التفاعلي، موازنة المعادلات، التفاعلات، مستكشف الخواص، بنية الجزيئات، الرسومات، قاموس، كروت تعليمية، مراجعة القوانين، بحث موحّد.

**للأستاذ (لوحة التحكم)**
- الطلاب والاشتراكات، استيراد CSV، أكواد الاشتراك وطباعة شيتات.
- المحتوى: كورسات، دروس، مذكرات، امتحانات، بنك أسئلة، واجبات، معمل، قوانين.
- المحفظة: مراجعة طلبات الشحن، إيداع/خصم يدوي، تقرير وتسوية.
- تقارير CSV، سجل تدقيق، صحة النظام، نسخ احتياطي.
- تحقق بخطوتين (TOTP) لحساب الإدارة، وأكواد استرداد.

## التشغيل محليًا

يتطلب Node.js 18.18+ (الاختبارات تتطلب Node 22+).

```bash
git clone https://github.com/0xBx2/Elshehab.git
cd Elshehab
npm install
cp .env.example .env
npx prisma migrate deploy
node prisma/seed.js --demo
npm run dev
```

`.env` — المتغيرات المقروءة فعليًا من الكود:

| المتغير | الغرض |
| --- | --- |
| `DATABASE_URL` | مسار ملف SQLite |
| `UPLOAD_DIR` | مجلد الملفات المرفوعة |
| `MAX_UPLOAD_MB` | أقصى حجم للملف الواحد |
| `BASE_URL` | رابط الموقع الكامل (روابط البريد والكوكيز) |
| `TRUST_PROXY` | `1` خلف nginx فقط |
| `ADMIN_NAME`, `ADMIN_PHONE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | حساب الأستاذ الأول (seed) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | البريد (اختياري) |
| `MAIL_FROM_NAME`, `MAIL_FROM` | اسم المرسل وعنوانه |
| `SUPPORT_WHATSAPP`, `VODAFONE_CASH_NUMBER`, `INSTAPAY_HANDLE` | بيانات التواصل والدفع الابتدائية |

## السكربتات

```bash
npm run dev            # تطوير
npm run build          # prisma generate + next build
npm start              # تشغيل الإنتاج (PORT من البيئة)
npm run db:migrate     # prisma migrate deploy
npm run seed           # بيانات أولية
npm run make-admin     # ترقية حساب لأدمن
npm test               # كل الاختبارات (قاعدة مؤقتة لكل ملف)
npm run backup         # تصدير نسخة احتياطية
```

## النشر

مستهدف Pterodactyl (egg Node.js). نقاط مهمة:

- أمر التشغيل: `npm run db:migrate && npm run build && npm start`.
- `BASE_URL` على `https://…` لتفعيل كوكيز `Secure` وHSTS.
- `TRUST_PROXY=1` فقط عند وجود nginx أمام السيرفر.
- التفاصيل الكاملة في `DEPLOY.md`.

## بنية المشروع

```
app/                صفحات ومسارات App Router
app/admin/          لوحة التحكم
app/lab/            معمل الكيمياء
components/         مكونات الواجهة
lib/                منطق الخادم: وصول، محفظة، أكواد، بريد، تدقيق
lib/actions/        Server Actions
prisma/             المخطط والترحيلات والبيانات الأولية
scripts/            اختبارات، نسخ احتياطي، أدوات تشغيل
public/             ملفات ثابتة
```

## حالة المشروع

مشروع صغير تحت التطوير، مستخدم في موقع واحد. لا يوجد ضمان استقرار للـAPI ولا أرقام استخدام.

## الترخيص

MIT — شوف [`LICENSE`](LICENSE). Copyright (c) 2026 0xBx2.

---

# English

## Overview

- **Next.js 15** App Router, JavaScript (no TypeScript).
- **Prisma + SQLite** — a single database file.
- **Arabic RTL UI**, dark theme by default with an optional light theme. Colors live in `app/theme.css`.
- No mandatory external services: no payment gateway, no cloud storage. Email (SMTP) is optional.
- Uploaded files (video, PDF) stay on the server disk, outside the repository.

Screenshots above: the home page and the periodic table in the lab.

## Features

**Students**
- Courses and lessons: video, PDF notes, in-video questions, notes and favorites.
- Exams: time limit, attempt limit, automatic grading, results with per-question breakdown.
- Homework, study planner, notifications.
- Wallet: top-up requests with a transfer receipt (Vodafone Cash / InstaPay), lesson purchases, refunds.
- Subscription codes: full year, lesson quota, or single lesson.
- Mandatory email confirmation before use.

**Parents**
- Account linked through the student's code, with progress, grades, spending and periodic reports.

**Lab** (public)
- Interactive periodic table, equation balancer, reactions, property explorer, molecular structures, diagrams, dictionary, flashcards, law review, unified search.

**Teacher (admin panel)**
- Students and enrollments, CSV import, subscription codes and printable sheets.
- Content: courses, lessons, materials, exams, question bank, homework, lab content, laws.
- Wallet: review top-ups, manual credit/debit, report and reconciliation.
- CSV reports, audit log, health page, backups.
- TOTP two-factor authentication for the admin account, with recovery codes.

## Run locally

Requires Node.js 18.18+ (tests require Node 22+).

```bash
git clone https://github.com/0xBx2/Elshehab.git
cd Elshehab
npm install
cp .env.example .env
npx prisma migrate deploy
node prisma/seed.js --demo
npm run dev
```

`.env` — variables actually read by the code:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | SQLite file path |
| `UPLOAD_DIR` | Upload directory |
| `MAX_UPLOAD_MB` | Maximum size per uploaded file |
| `BASE_URL` | Full site URL (email links, cookies) |
| `TRUST_PROXY` | `1` behind nginx only |
| `ADMIN_NAME`, `ADMIN_PHONE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin account (seed) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | Email (optional) |
| `MAIL_FROM_NAME`, `MAIL_FROM` | Sender name and address |
| `SUPPORT_WHATSAPP`, `VODAFONE_CASH_NUMBER`, `INSTAPAY_HANDLE` | Initial contact and payment details |

## Scripts

```bash
npm run dev            # development
npm run build          # prisma generate + next build
npm start              # production server (PORT from env)
npm run db:migrate     # prisma migrate deploy
npm run seed           # seed data
npm run make-admin     # promote an account to admin
npm test               # full test suite (disposable DB per file)
npm run backup         # export a backup
```

## Deployment

Targets Pterodactyl (Node.js egg).

- Start command: `npm run db:migrate && npm run build && npm start`.
- `BASE_URL` must be `https://…` to enable `Secure` cookies and HSTS.
- `TRUST_PROXY=1` only when nginx sits in front of the server.
- Full details in `DEPLOY.md`.

## Project layout

```
app/                App Router pages and routes
app/admin/          Admin panel
app/lab/            Chemistry lab
components/         UI components
lib/                Server logic: access, wallet, codes, email, audit
lib/actions/        Server Actions
prisma/             Schema, migrations, seed
scripts/            Tests, backups, operational tools
public/             Static assets
```

## Status

Small project under active development, running one live site. No API stability guarantees, no usage numbers.

## License

MIT — see [`LICENSE`](LICENSE). Copyright (c) 2026 0xBx2.
