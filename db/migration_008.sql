ALTER TABLE regions ADD COLUMN IF NOT EXISTS alt_name text, ADD COLUMN IF NOT EXISTS source_name text, ADD COLUMN IF NOT EXISTS source_url text;
CREATE TABLE IF NOT EXISTS region_history(
 id bigserial PRIMARY KEY, region_id int NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
 changed_by int REFERENCES users(id), changed_at timestamptz NOT NULL DEFAULT now(),
 reason text, old jsonb NOT NULL, new jsonb NOT NULL);
CREATE INDEX IF NOT EXISTS region_history_region_idx ON region_history(region_id,id DESC);
UPDATE roles SET perms=(SELECT array_agg(DISTINCT v) FROM unnest(perms||ARRAY['villages.view','villages.create','villages.edit','villages.verify','villages.import','villages.export']) v) WHERE slug='geo_manager';
UPDATE roles SET perms=(SELECT array_agg(DISTINCT v) FROM unnest(perms||ARRAY['villages.view']) v) WHERE slug IN ('content_manager','moderator','viewer');
UPDATE roles SET perms=(SELECT array_agg(DISTINCT v) FROM unnest(perms||ARRAY['villages.view','villages.import','villages.export']) v) WHERE slug='data_manager';
UPDATE roles SET perms=(SELECT array_agg(DISTINCT v) FROM unnest(perms||ARRAY['villages.view','villages.create','villages.edit','villages.delete','villages.verify','villages.merge','villages.import','villages.export','geography.manage']) v) WHERE slug='admin';
