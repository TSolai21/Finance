-- RAM FINANCE: SPLIT PAYMENT (CASH + UPI) & DRAFT COLLECTION WORKFLOW
-- Allows collections to be saved as Draft before moving to Manager ('Pending Approval'),
-- and supports Split payment mode (e.g., 400 Cash + 100 UPI).

-- 1. Update payment_mode check constraint to include 'Split'
ALTER TABLE collections DROP CONSTRAINT IF EXISTS collections_payment_mode_check;
ALTER TABLE collections ADD CONSTRAINT collections_payment_mode_check
  CHECK (payment_mode IN ('Cash', 'UPI', 'Bank Transfer', 'Split'));

-- 2. Add split amount breakdown columns
ALTER TABLE collections
ADD COLUMN IF NOT EXISTS cash_amount NUMERIC(10,2) DEFAULT 0,
ADD COLUMN IF NOT EXISTS upi_amount NUMERIC(10,2) DEFAULT 0;

-- 3. Backfill existing rows for consistent Cash Desk & Report aggregation
UPDATE collections
SET cash_amount = CASE WHEN payment_mode = 'Cash' THEN amount ELSE 0 END,
    upi_amount = CASE WHEN payment_mode IN ('UPI', 'Bank Transfer') THEN amount ELSE 0 END
WHERE (cash_amount IS NULL OR cash_amount = 0)
  AND (upi_amount IS NULL OR upi_amount = 0);
