-- سياسة التحميل لكل مذكرة. عمود nullable، فالإضافة ALTER TABLE عادي
-- من غير إعادة بناء ولا backfill. null = قراءة بس (الافتراضي الآمن).
ALTER TABLE "Material" ADD COLUMN "downloadPolicy" TEXT;
