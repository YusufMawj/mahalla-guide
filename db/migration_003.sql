-- migration_003: add shiyakha level (must run in its own transaction before migration_004)
ALTER TYPE region_level ADD VALUE IF NOT EXISTS 'shiyakha';
