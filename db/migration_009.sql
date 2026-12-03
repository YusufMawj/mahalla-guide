-- Phase C: activity images (media management)
CREATE TABLE IF NOT EXISTS activity_images(
 id serial PRIMARY KEY,
 business_id int NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 public_id text NOT NULL,                -- storage key (cloudinary public_id)
 url text NOT NULL,
 format text, bytes int, width int, height int,
 alt_text text,
 is_primary boolean NOT NULL DEFAULT false,
 display_order int NOT NULL DEFAULT 0,
 uploaded_by int REFERENCES users(id) ON DELETE SET NULL,
 uploader_label text,                    -- public submissions: free label, no account
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
 created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX IF NOT EXISTS idx_activity_images_biz ON activity_images(business_id);

-- media.* permissions for seeded roles
UPDATE roles SET perms=(SELECT array_agg(DISTINCT x) FROM unnest(perms || ARRAY['media.view','media.review','media.edit','media.delete']) AS x) WHERE slug='admin';
UPDATE roles SET perms=(SELECT array_agg(DISTINCT x) FROM unnest(perms || ARRAY['media.view','media.review']) AS x) WHERE slug='moderator';
