-- دفعة توليد الأكواد: عشان ورقة الطباعة تعرف الأكواد اللي اتولدت مع بعض
ALTER TABLE "Code" ADD COLUMN "batch" TEXT;
CREATE INDEX "Code_batch_idx" ON "Code"("batch");
