-- باسورد مؤقت للأدمن: لازم يتغير في أول دخول قبل أي استخدام للوحة
ALTER TABLE "User" ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;
