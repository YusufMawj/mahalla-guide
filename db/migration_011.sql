-- 011: ZIP image attachments on import rows
alter table import_rows add column if not exists image_public_id text;
alter table import_rows add column if not exists image_url text;
alter table import_rows add column if not exists image_format text;
alter table import_rows add column if not exists image_bytes int;
