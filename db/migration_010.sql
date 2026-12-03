-- Phase D: bulk activities import
ALTER TABLE businesses DROP CONSTRAINT IF EXISTS businesses_data_origin_check;
ALTER TABLE businesses ADD CONSTRAINT businesses_data_origin_check CHECK(data_origin IN('official','owner_submitted','community_submitted','editor','import'));
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS facebook text;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS instagram text;
CREATE TABLE IF NOT EXISTS import_batches(
 id serial PRIMARY KEY,
 user_id int REFERENCES users(id),
 filename text,
 status text NOT NULL DEFAULT 'preview' CHECK(status IN('preview','running','done','failed','rolled_back')),
 total int NOT NULL DEFAULT 0,
 imported int NOT NULL DEFAULT 0,
 updated int NOT NULL DEFAULT 0,
 skipped int NOT NULL DEFAULT 0,
 rejected int NOT NULL DEFAULT 0,
 error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz);
CREATE TABLE IF NOT EXISTS import_rows(
 id bigserial PRIMARY KEY,
 batch_id int NOT NULL REFERENCES import_batches(id) ON DELETE CASCADE,
 row_num int NOT NULL,
 raw jsonb NOT NULL,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','invalid','unknown_geo','unknown_cat','dup_exact','dup_possible','imported','updated','skipped','failed','excluded')),
 error text,
 region_id int,
 category_id int,
 match_business_id int,
 business_id int,
 decision text,
 prev jsonb,
 image_note text,
 UNIQUE(batch_id,row_num));
CREATE INDEX IF NOT EXISTS import_rows_batch ON import_rows(batch_id);
UPDATE roles SET perms=(SELECT array_agg(DISTINCT v) FROM unnest(perms||ARRAY['activities.import','activities.import.preview','activities.import.execute','activities.import.update_existing','activities.import.rollback','activities.import.history','activities.export']) v) WHERE slug IN('admin','data_manager');
