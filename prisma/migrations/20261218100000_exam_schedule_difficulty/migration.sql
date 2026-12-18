-- صعوبة السؤال، ونشر مجدول للامتحان
ALTER TABLE "Question" ADD COLUMN "difficulty" TEXT;
ALTER TABLE "Exam" ADD COLUMN "publishAt" DATETIME;
