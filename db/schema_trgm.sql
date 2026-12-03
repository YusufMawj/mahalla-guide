-- NOT TESTED here (test Postgres lacked pg_trgm). Run on Neon.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX ON businesses USING gin (name_ar gin_trgm_ops);
CREATE INDEX ON regions USING gin (name_norm gin_trgm_ops);
