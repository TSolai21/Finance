-- RAM FINANCE: CLIENT FEEDBACK ROUND 2 MIGRATION
-- Adds secondary client ID, nominee UID, loan-level center_id, yearly/diminishing LAP fields,
-- MF client/co-applicant photo links, and Microfinance client attendance tracking.

-- 1. ENHANCE CUSTOMERS TABLE
ALTER TABLE customers
ADD COLUMN IF NOT EXISTS secondary_id_type TEXT,
ADD COLUMN IF NOT EXISTS secondary_id_number TEXT,
ADD COLUMN IF NOT EXISTS nominee_uid TEXT;

-- 2. ENHANCE LOANS TABLE
ALTER TABLE loans
ADD COLUMN IF NOT EXISTS center_id UUID REFERENCES centers(id),
ADD COLUMN IF NOT EXISTS annual_interest_rate NUMERIC(5,2),
ADD COLUMN IF NOT EXISTS interest_type TEXT DEFAULT 'Flat',
ADD COLUMN IF NOT EXISTS client_photo_url TEXT;

-- 3. MICROFINANCE CLIENT ATTENDANCE TABLE (For Attendance-Based Yearly Benefit)
CREATE TABLE IF NOT EXISTS mf_attendance (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  loan_id UUID REFERENCES loans(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
  center_id UUID REFERENCES centers(id),
  meeting_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL CHECK (status IN ('Present', 'Absent')),
  marked_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(loan_id, meeting_date)
);

ALTER TABLE mf_attendance ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Allow public access" ON mf_attendance;
CREATE POLICY "Allow public access" ON mf_attendance FOR ALL USING (true) WITH CHECK (true);
