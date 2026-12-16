-- طريقة تأكيد الحساب: بريد أو أدمن، ومين أكّده وامتى
ALTER TABLE "User" ADD COLUMN "verifyMethod" TEXT;
ALTER TABLE "User" ADD COLUMN "verifiedBy" TEXT;
ALTER TABLE "User" ADD COLUMN "verifiedAt" DATETIME;
