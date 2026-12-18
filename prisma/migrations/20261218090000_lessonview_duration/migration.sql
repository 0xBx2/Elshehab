-- إصلاح انحراف: عمود durationSeconds كان في المخطط بس مش في أي ترحيل،
-- فأي تثبيت جديد (زي قاعدة الاختبارات) كان بيفشل عند كتابة مشاهدة حصة.
DROP INDEX IF EXISTS "Code_year_idx";

PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_LessonView" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "opens" INTEGER NOT NULL DEFAULT 0,
    "watchSeconds" INTEGER NOT NULL DEFAULT 0,
    "lastPosition" INTEGER NOT NULL DEFAULT 0,
    "durationSeconds" INTEGER NOT NULL DEFAULT 0,
    "finished" BOOLEAN NOT NULL DEFAULT false,
    "firstAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LessonView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonView_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_LessonView" ("firstAt", "id", "lastAt", "lastPosition", "lessonId", "opens", "userId", "watchSeconds") SELECT "firstAt", "id", "lastAt", "lastPosition", "lessonId", "opens", "userId", "watchSeconds" FROM "LessonView";
DROP TABLE "LessonView";
ALTER TABLE "new_LessonView" RENAME TO "LessonView";
CREATE INDEX "LessonView_lessonId_idx" ON "LessonView"("lessonId");
CREATE INDEX "LessonView_userId_idx" ON "LessonView"("userId");
CREATE UNIQUE INDEX "LessonView_userId_lessonId_key" ON "LessonView"("userId", "lessonId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
