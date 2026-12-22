-- فهارس للاستعلامات المتكررة: الجلسات المنتهية، والنشر المجدول
CREATE INDEX IF NOT EXISTS "Session_expiresAt_idx" ON "Session"("expiresAt");
CREATE INDEX IF NOT EXISTS "Lesson_publishAt_idx" ON "Lesson"("publishAt");
CREATE INDEX IF NOT EXISTS "Exam_publishAt_idx" ON "Exam"("publishAt");
CREATE INDEX IF NOT EXISTS "Assignment_publishAt_idx" ON "Assignment"("publishAt");
