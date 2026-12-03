ALTER TYPE verify_status ADD VALUE IF NOT EXISTS 'under_review';
ALTER TYPE verify_status ADD VALUE IF NOT EXISTS 'rejected';
ALTER TYPE verify_status ADD VALUE IF NOT EXISTS 'needs_correction';
