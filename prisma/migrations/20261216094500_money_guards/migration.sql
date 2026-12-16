-- حماية الفلوس على مستوى قاعدة البيانات نفسها، مش الكود بس.

-- 1) الرصيد مينفعش يبقى سالب: أي إدخال بيخلي المجموع أقل من صفر بيترفض
CREATE TRIGGER IF NOT EXISTS wallet_entry_no_negative
BEFORE INSERT ON "WalletEntry"
FOR EACH ROW
WHEN (SELECT COALESCE(SUM("amount"), 0) FROM "WalletEntry" WHERE "userId" = NEW."userId") + NEW."amount" < 0
BEGIN
  SELECT RAISE(ABORT, 'NEGATIVE_BALANCE');
END;

-- 2) إيداع شحن واحد لكل طلب شحن، ومفيش استرجاع مكرر لنفس المرجع
CREATE UNIQUE INDEX IF NOT EXISTS "WalletEntry_ref_unique"
ON "WalletEntry" ("kind", "refType", "refId")
WHERE "refId" IS NOT NULL AND "kind" IN ('topup', 'refund');
