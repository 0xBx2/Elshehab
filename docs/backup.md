# النسخ الاحتياطي والاسترجاع

النسخة الاحتياطية ملف واحد مضغوط (`.json.gz`) فيه كل جداول قاعدة البيانات، مع أعداد الصفوف
وبصمة SHA-256. البصمة بتتحسب على البيانات نفسها، فأي تغيير في الملف بيترفض.

## الأوامر

```bash
npm run backup                      # تصدير كامل → backups/elshehab-backup-<وقت>.json.gz
npm run backup -- --out /path --keep 30   # مكان تاني، والاحتفاظ بآخر 30 نسخة
npm run backup:verify -- backups/elshehab-backup-....json.gz
npm run backup:compare -- A.json.gz B.json.gz
npm run backup:restore -- backups/....json.gz --yes
npm run test:backup                 # دورة كاملة على نسخة منفصلة
```

## الاسترجاع

الاسترجاع بيمسح كل البيانات الحالية. عشان كده:

1. من غير `--yes` الأمر بيوقف ويقول المسار اللي هيمسحه — مفيش مسح بالغلط.
2. قبل المسح بيعمل نسخة أمان `pre-restore-<وقت>.json.gz` في `backups/`.
3. بعد الاسترجاع بيقارن أعداد كل جدول بالملف، ولو فيه فرق بيقول الجدول ورقمين.

## نسخة تلقائية (cron)

```cron
15 3 * * * cd /path/to/elshehab && /usr/bin/node scripts/backup.js export --keep 14 >> backups/cron.log 2>&1
```

## تحذير مهم عن قاعدة البيانات

قاعدة البيانات SQLite بتشتغل بوضع WAL. **نسخ ملف `elshehab.db` بـ `cp` مش نسخة صحيحة**:
وقت الاختبار كان ملف الداتابيز حجمه صفر والبيانات كلها في ملف الـ WAL، فأي `cp` كان هيسيب
النسخة فاضية من غير أي رسالة خطأ. لو محتاج نسخة من ملف الداتابيز نفسه استخدم:

```bash
node -e "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.\$executeRawUnsafe(\"VACUUM INTO '/path/copy.db'\").then(()=>p.\$disconnect())"
```

التصدير بتاع المنصة (`npm run backup`) مش معتمد على نسخ الملفات خالص — بيقرأ من قاعدة
البيانات ويسجل كل صف، فالـ WAL مش مؤثر فيه.
