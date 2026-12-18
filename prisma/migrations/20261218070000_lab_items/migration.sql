-- محتوى المعمل قابل للتعديل من اللوحة
CREATE TABLE "LabItem" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "section" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isHidden" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL,
    "updatedBy" TEXT
);
CREATE UNIQUE INDEX "LabItem_section_itemId_key" ON "LabItem"("section", "itemId");
CREATE INDEX "LabItem_section_sortOrder_idx" ON "LabItem"("section", "sortOrder");
