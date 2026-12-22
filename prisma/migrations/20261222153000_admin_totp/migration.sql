-- التحقق بخطوتين للأدمن: أعمدة جديدة كلها nullable.
-- إضافة عمود nullable في SQLite = ALTER TABLE ADD COLUMN، مفيش إعادة بناء
-- للجدول ومفيش backfill ومفيش فقدان صفوف.

ALTER TABLE "User" ADD COLUMN "totpSecret" TEXT;
ALTER TABLE "User" ADD COLUMN "totpPendingSecret" TEXT;
ALTER TABLE "User" ADD COLUMN "totpPendingAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "totpEnabledAt" DATETIME;
ALTER TABLE "User" ADD COLUMN "totpLastStep" INTEGER;
ALTER TABLE "User" ADD COLUMN "totpRecovery" TEXT;
ALTER TABLE "User" ADD COLUMN "totpFailCount" INTEGER;
ALTER TABLE "User" ADD COLUMN "totpLockedUntil" DATETIME;
