-- Phase 2a: enum additions must run in their own transaction before migration_006
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'viewer';
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'custom';
