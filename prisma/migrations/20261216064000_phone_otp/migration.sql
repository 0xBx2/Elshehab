-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "guardianPhone" TEXT,
    "parentCode" TEXT,
    "email" TEXT,
    "passwordHash" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "phoneVerified" BOOLEAN NOT NULL DEFAULT false,
    "otpHash" TEXT,
    "otpExpires" DATETIME,
    "otpAttempts" INTEGER NOT NULL DEFAULT 0,
    "otpSentAt" DATETIME,
    "emailTokenHash" TEXT,
    "emailTokenExpires" DATETIME,
    "resetTokenHash" TEXT,
    "resetExpires" DATETIME,
    "role" TEXT NOT NULL DEFAULT 'student',
    "grade" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastLoginAt" DATETIME
);
INSERT INTO "new_User" ("createdAt", "email", "emailTokenExpires", "emailTokenHash", "emailVerified", "grade", "guardianPhone", "id", "isActive", "lastLoginAt", "name", "parentCode", "passwordHash", "phone", "resetExpires", "resetTokenHash", "role") SELECT "createdAt", "email", "emailTokenExpires", "emailTokenHash", "emailVerified", "grade", "guardianPhone", "id", "isActive", "lastLoginAt", "name", "parentCode", "passwordHash", "phone", "resetExpires", "resetTokenHash", "role" FROM "User";
DROP TABLE "User";
ALTER TABLE "new_User" RENAME TO "User";
CREATE UNIQUE INDEX "User_phone_key" ON "User"("phone");
CREATE UNIQUE INDEX "User_parentCode_key" ON "User"("parentCode");
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

