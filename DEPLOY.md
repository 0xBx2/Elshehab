# النشر على Pterodactyl (سيرفر الأستاذ)

المنصة بتشتغل جوه سيرفر Node.js في البانل، والبورت بيحدده البانل، والدومين
`shehabc.duckdns.org` بيتمدّم من الهوست على البورت ده عن طريق reverse proxy.

---

## 1) قبل ما تبدأ

- Node.js 18.18 أو أحدث جوه السيرفر (البانل بيوفّره في egg بتاع Node.js).
- مساحة على القرص للفيديوهات والمذكرات: **5 جيجا على الأقل** (الفيديوهات بتاخد مكان).
- الرام: البناء محتاج **1 جيجا على الأقل** (والأفضل 1.5 جيجا). التشغيل العادي محتاج حوالي 300 ميجا.

## 2) إعدادات الـ egg في البانل

| الحقل | القيمة |
|---|---|
| Startup Command | `node "/home/container/${MAIN_FILE}" ${NODE_ARGS}` |
| `MAIN_FILE` | `start.js` |
| `NODE_PACKAGES` | (فاضي) |
| `NODE_ARGS` | (فاضي) |
| `PORT` | البورت اللي البانل بيديه (متغيّر بيئة جاهز) |

ملحوظة: البانل بيشغّل `npm install` لو فيه `package.json`، وبعدها بيشغّل `start.js`.
`start.js` هو اللي بيبني المشروع أول مرة (أو لما الكود يتغيّر) وبعدها بيشغّل السيرفر.

**حزم التشغيل:** `prisma` (الـCLI) موجود في `dependencies` مش `devDependencies`، لأن
`start.js` بيشغّله في كل تشغيل (`prisma migrate deploy`). كده `npm install --omit=dev`
بينزّله برضه، ومش معتمدين على سلوك npm مع الـpeer dependencies. أي حزمة تانية محتاجة
وقت التشغيل لازم تتحط في `dependencies` مش `devDependencies`.

**عنوان الـIP:** حدود المحاولات وعمود IP في سجل التدقيق بيقروا `x-forwarded-for` بس لما
`TRUST_PROXY=1` متظبط في متغيرات البيئة. ده صح لما فيه nginx قدام السيرفر (اللي بيحط الهيدر
بنفسه). لو السيرفر مكشوف على النت مباشرة، سيب المتغيّر فاضي — ساعتها الهيدر مش موثوق،
والحدود المبنية على الحساب بس هي اللي بتشتغل.

## 3) متغيّرات البيئة (Environment Variables)

من صفحة السيرفر في البانل → Startup / Environment، ضيف المتغيّرات دي:

```
DATABASE_URL=file:/home/container/elshehab-data/elshehab.db
UPLOAD_DIR=/home/container/elshehab-data/uploads
BASE_URL=https://shehabc.duckdns.org
MAX_UPLOAD_MB=512

ADMIN_NAME=محمد سامي شهاب
ADMIN_PHONE=01xxxxxxxxx
ADMIN_PASSWORD=كلمة-سر-قوية-هنا
```

- `DATABASE_URL` و `UPLOAD_DIR` **برة مجلد الكود** (`/home/container/elshehab-data`)
  عشان البيانات والملفات تفضل موجودة مع كل تحديث.
- `PORT` البانل بيضيفه لوحده — متكتبهوش.
- ممنوع تحط أي أسرار في الريبو. `.env` مش بيتعمل commit أصلًا.

## 3-ب) البريد (اختياري لحد ما يبقى عندك مزوّد)

تأكيد البريد واستعادة كلمة السر بيستخدموا SMTP. ضيف المتغيّرات دي لو عايزهم:

```
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=you@example.com
SMTP_PASS=كلمة-سر-التطبيق
MAIL_FROM=you@example.com
MAIL_FROM_NAME=أكاديمية الشهاب
```

- لو سبتهم فاضيين، المنصة بتشتغل عادي والبريد بيتعطّل، ولوحة التحكم > الإعدادات
  بتقول «الإرسال مش متظبط».
- بعد ما تظبطهم، فعّل «إلزام تأكيد البريد» من نفس الصفحة.
- أي مزوّد مجاني بيدي «كلمة سر تطبيق» (App Password) بدل كلمة السر العادية.

## 4) أول تشغيل

1. من الـ console في البانل، شغّل مرة واحدة:

   ```bash
   node prisma/seed.js --demo
   ```

   ده بيعمل حساب الأستاذ (أدمن) من `ADMIN_PHONE` و `ADMIN_PASSWORD`،
   ومحتوى تجريبي (كورس + درس + امتحان) تقدر تمسحه بعدين من لوحة التحكم.

   > لو نسيت تحدد `ADMIN_PASSWORD`، السكربت بيولّد واحد ويطبعه في الكونسول مرة واحدة.

2. اضغط Start (أو Restart). اللوج بيقول:
   - `بناء جديد مطلوب: ...` أول مرة، وبعدها
   - `هستخدم البناء الموجود: البناء الموجود محدّث.`

3. افتح `https://shehabc.duckdns.org` — المفروض تلاقي الصفحة الرئيسية.
4. ادخل على `/admin` بالرقم وكلمة السر.

## 5) التحديثات بعد كده

كل تحديث يدوي (مفيش deploy تلقائي):

```bash
git fetch --all
git reset --hard origin/main
```

بعدين Restart من البانل. `start.js` بيكتشف إن الكود اتغيّر، بيعمل build جديد مرة واحدة،
وبيشغّل السيرفر. البيانات والملفات مش بتتأثر لأنها برة الريبو.

## 6) النسخ الاحتياطي

كل حاجة مهمة في مجلد واحد: `/home/container/elshehab-data`

```bash
tar -czf backup-$(date +%F).tar.gz -C /home/container elshehab-data
```

## 7) لو حصلت مشكلة

| الرسالة | الحل |
|---|---|
| `متغيّر PORT مش متظبط` | البانل مش بيبعت PORT — راجع إعدادات الـ egg. |
| `متغيّر DATABASE_URL مش متظبط` | ضيفه في Environment Variables. |
| `فشل: بناء المشروع` و `JavaScript heap out of memory` | الرام قليلة. زوّد الرام لـ 1.5 جيجا أو أضف swap. |
| الصفحة بتفتح 502 | السيرفر لسه بيبني، أو البورت مش مطابق للبروكسي. راجع اللوج. |
| الفيديوهات مش بتشتغل | تأكد إن `UPLOAD_DIR` موجود ومكتوب فيه، وإن حجم الملف أقل من `MAX_UPLOAD_MB`. |

## 8) الـ reverse proxy على الهوست

على الهوست (nginx) لازم يبقى فيه:

```nginx
server {
    server_name shehabc.duckdns.org;
    client_max_body_size 600M;   # عشان رفع الفيديوهات

    location / {
        proxy_pass http://127.0.0.1:PORT;   # نفس البورت اللي البانل بيديه
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
    }
}
```

`BASE_URL` لازم يبقى `https://shehabc.duckdns.org` عشان الكوكيز تتعمل `Secure`.

### HSTS — سطر في nginx

المنصة بتبعت `Strict-Transport-Security` بنفسها لما `BASE_URL` يبدأ بـ `https://`.
لو عايزه من nginx كمان (أو لو البانل بيقف قدامها)، حطه في بلوك الـ server:

```nginx
add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
```

**متضيفش `preload`** قبل ما تتأكد إن كل النطاقات الفرعية شغالة على https — الخطوة دي
صعب التراجع عنها (المتصفحات بتحفظها شهور).

### التحقق بخطوتين

- التفعيل من **الطلاب → أمان الحساب**. الأستاذ يحتاج تطبيق مصادقة على موبايله.
- أكواد الاسترداد بتظهر مرة واحدة وقت التفعيل — لازم يحفظها.
- **لو الموبايل وأكواد الاسترداد ضاعوا**: من على السيرفر، جوه مجلد المشروع:

```bash
node scripts/2fa-reset.js 01xxxxxxxxx
```

بيمسح التحقق بخطوتين للحساب ده بس، ويسجّل العملية في سجل التدقيق. بعده يدخل بكلمة السر
ويفعّلها من جديد. السكربت محتاج وصول للسيرفر — يعني لازم حد عنده SSH، وده المقصود.
