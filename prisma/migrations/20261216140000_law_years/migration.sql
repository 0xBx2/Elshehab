-- سنة دراسية لقانون: الأستاذ بيغيّرها من لوحة الإدارة من غير كود
CREATE TABLE "LawYear" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lawId" TEXT NOT NULL,
    "years" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    "updatedBy" TEXT
);
CREATE UNIQUE INDEX "LawYear_lawId_key" ON "LawYear"("lawId");
