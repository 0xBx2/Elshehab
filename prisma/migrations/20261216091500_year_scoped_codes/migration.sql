-- كود بيفتح حصة واحدة من اختيار الطالب، مربوط بسنة دراسية
CREATE TABLE "new_Code" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'course',
    "year" TEXT,
    "courseId" TEXT,
    "durationDays" INTEGER,
    "maxUses" INTEGER NOT NULL DEFAULT 1,
    "uses" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "expiresAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT,
    "batch" TEXT,
    "usedByUserId" TEXT,
    "usedOnLessonId" TEXT,
    "usedAt" DATETIME,
    CONSTRAINT "Code_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_Code" ("id","code","scope","year","courseId","durationDays","maxUses","uses","note","isActive","expiresAt","createdAt","createdBy","batch")
SELECT "id","code",'course',NULL,"courseId","durationDays","maxUses","uses","note","isActive","expiresAt","createdAt","createdBy","batch" FROM "Code";
DROP TABLE "Code";
ALTER TABLE "new_Code" RENAME TO "Code";
CREATE UNIQUE INDEX "Code_code_key" ON "Code"("code");
CREATE INDEX "Code_courseId_idx" ON "Code"("courseId");
CREATE INDEX "Code_batch_idx" ON "Code"("batch");
CREATE INDEX "Code_year_idx" ON "Code"("year");
