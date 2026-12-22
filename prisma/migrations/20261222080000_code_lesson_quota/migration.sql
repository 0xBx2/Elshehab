-- كوتة حصص داخل كود الاشتراك: عدد الحصص + المستخدم منها
ALTER TABLE "Code" ADD COLUMN "lessonQuota" INTEGER;
ALTER TABLE "Code" ADD COLUMN "quotaUsed" INTEGER NOT NULL DEFAULT 0;
