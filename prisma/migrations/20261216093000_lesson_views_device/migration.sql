-- فتحات الفيديو لكل طالب + جهاز واحد في نفس الوقت
ALTER TABLE "Lesson" ADD COLUMN "maxOpens" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "User" ADD COLUMN "deviceKey" TEXT;
ALTER TABLE "User" ADD COLUMN "deviceSeenAt" DATETIME;

CREATE TABLE "LessonView" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "opens" INTEGER NOT NULL DEFAULT 0,
    "watchSeconds" INTEGER NOT NULL DEFAULT 0,
    "lastPosition" INTEGER NOT NULL DEFAULT 0,
    "firstAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LessonView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LessonView_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "LessonView_userId_lessonId_key" ON "LessonView"("userId", "lessonId");
CREATE INDEX "LessonView_lessonId_idx" ON "LessonView"("lessonId");
CREATE INDEX "LessonView_userId_idx" ON "LessonView"("userId");
