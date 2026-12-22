-- جدول جديد لتذاكر التحقق بخطوتين. إنشاء جدول مش بيلمس أي بيانات قائمة.
CREATE TABLE "TwoFactorTicket" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "tokenHash" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TwoFactorTicket_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "TwoFactorTicket_tokenHash_key" ON "TwoFactorTicket"("tokenHash");
CREATE INDEX "TwoFactorTicket_expiresAt_idx" ON "TwoFactorTicket"("expiresAt");
