-- إيقاف مؤقت لكل الإشعارات: فاضي = مفيش إيقاف
ALTER TABLE "NotificationPref" ADD COLUMN "pausedUntil" DATETIME;
