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

## نسخة تلقائية على Pterodactyl (كل يوم 3:15 صباحًا)

الأسهل من غير ما تدخل على السيرفر: من لوحة Pterodactyl، تبويب **Schedules** في السيرفر،
اعمل جدول جديد باسم `backup`، Cron `15 3 * * *`، وضيف Task نوعه **Command** بالظبط كده:

```
cd /home/container && node scripts/backup.js export --out /home/container/backups --keep 14
```

ولو بتفضّل crontab جوه الكونتينر، السطر الجاهز:

```
15 3 * * * cd /home/container && node scripts/backup.js export --out /home/container/backups --keep 14 >> /home/container/backups/cron.log 2>&1
```

النسخ بتتحفظ في `/home/container/backups` — ومجلد `backups/` متجاهَل في git، فمش هيتعمله كوميت.

## التقارير المجدولة (نفس مجلد النسخ الاحتياطي)

التقرير الأسبوعي بيتكتب ملف Markdown في `reports/`، واسمه بيقول نوعه والفترة اللي بيغطيها:

```
reports/elshehab-report-weekly-2026-12-10_to_2026-12-16.md
```

نفس فكرة الاحتفاظ: بيحتفظ بآخر 14 تقرير وبيمسح الأقدم (`--keep`).

من لوحة Pterodactyl، **Schedules** → جدول جديد اسمه `reports`، Cron `20 3 * * *`، Task نوعه **Command**:

```
cd /home/container && node scripts/report.js weekly --out /home/container/reports --keep 14
```

ولو بتفضّل crontab جوه الكونتينر:

```
20 3 * * * cd /home/container && node scripts/report.js weekly --out /home/container/reports --keep 14 >> /home/container/reports/cron.log 2>&1
```

تقرير فوري في أي وقت:

```bash
npm run report:weekly                        # آخر 7 أيام
npm run report:weekly -- --to 2026-12-16     # فترة تنتهي في تاريخ معيّن
```

**مهم:** النسخ دي جوه نفس السيرفر. لو السيرفر اتمسح أو المساحة اتلغت، النسخ بتتمسح معاه.
لأي حاجة مش قادر تخسرها، نزّل النسخة على جهازك أو على مساحة تانية برّه السيرفر (مثلاً من
مدير الملفات في اللوحة: تنزيل آخر ملف من `backups/` كل أسبوع).

## تحذير مهم عن قاعدة البيانات

قاعدة البيانات SQLite بتشتغل بوضع WAL. **نسخ ملف `elshehab.db` بـ `cp` مش نسخة صحيحة**:
وقت الاختبار كان ملف الداتابيز حجمه صفر والبيانات كلها في ملف الـ WAL، فأي `cp` كان هيسيب
النسخة فاضية من غير أي رسالة خطأ. لو محتاج نسخة من ملف الداتابيز نفسه استخدم:

```bash
node -e "const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.\$executeRawUnsafe(\"VACUUM INTO '/path/copy.db'\").then(()=>p.\$disconnect())"
```

التصدير بتاع المنصة (`npm run backup`) مش معتمد على نسخ الملفات خالص — بيقرأ من قاعدة
البيانات ويسجل كل صف، فالـ WAL مش مؤثر فيه.
