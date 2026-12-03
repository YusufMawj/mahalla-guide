-- Phase 2b: RBAC, admin user management, extended audit
CREATE TABLE IF NOT EXISTS roles(
 id serial PRIMARY KEY, slug text UNIQUE NOT NULL, name_ar text NOT NULL,
 perms text[] NOT NULL DEFAULT '{}', is_system boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now());

ALTER TABLE users ADD COLUMN IF NOT EXISTS name text,
 ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','pending')),
 ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now(),
 ADD COLUMN IF NOT EXISTS last_login timestamptz,
 ADD COLUMN IF NOT EXISTS role_id int REFERENCES roles(id),
 ADD COLUMN IF NOT EXISTS extra_perms text[] NOT NULL DEFAULT '{}',
 ADD COLUMN IF NOT EXISTS denied_perms text[] NOT NULL DEFAULT '{}';

ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS ip text;
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS result text NOT NULL DEFAULT 'ok';

-- default roles (system); perms use dot keys, '*' = everything
INSERT INTO roles(slug,name_ar,perms,is_system) VALUES
 ('super_admin','مشرف عام','{*}'::text[],true),
 ('admin','مدير النظام','{users.view,geo.view,geo.add_city,geo.edit_city,geo.delete_city,geo.add_village,geo.edit_village,geo.delete_village,geo.manage_districts,geo.import_export,biz.view,biz.add,biz.edit,biz.delete,biz.approve,biz.reject,biz.review,content.categories,content.images,content.business_data,content.pages,reports.audit,reports.export,reports.stats,system.settings,system.backups}'::text[],true),
 ('geo_manager','مدير الجغرافيا','{geo.view,geo.add_city,geo.edit_city,geo.delete_city,geo.add_village,geo.edit_village,geo.delete_village,geo.manage_districts,geo.import_export,biz.view,reports.stats}'::text[],true),
 ('content_manager','مدير المحتوى','{biz.view,biz.add,biz.edit,biz.delete,biz.approve,biz.reject,biz.review,content.categories,content.images,content.business_data,content.pages,reports.stats}'::text[],true),
 ('moderator','مراجع','{biz.view,biz.review,biz.approve,biz.reject,reports.stats}'::text[],true),
 ('data_manager','مدير البيانات','{geo.view,biz.view,geo.import_export,reports.export,reports.stats}'::text[],true),
 ('viewer','مشاهد','{geo.view,biz.view,reports.stats}'::text[],true)
ON CONFLICT (slug) DO NOTHING;

-- link the bootstrapped super admin to the super_admin role
UPDATE users u SET role_id=r.id FROM roles r WHERE r.slug='super_admin' AND u.role='super_admin' AND u.role_id IS NULL;

-- village scoping: any non-admin role may edit inside its assigned region subtree
CREATE OR REPLACE FUNCTION can_edit_region(uid int, rid int) RETURNS boolean AS $$
 WITH RECURSIVE up(id,parent_id) AS (SELECT id,parent_id FROM regions WHERE id=rid UNION ALL SELECT r.id,r.parent_id FROM regions r JOIN up ON r.id=up.parent_id)
 SELECT EXISTS(SELECT 1 FROM users u WHERE u.id=uid AND u.role IN('super_admin','admin'))
  OR EXISTS(SELECT 1 FROM user_regions ur JOIN up ON up.id=ur.region_id WHERE ur.user_id=uid) $$ LANGUAGE sql STABLE;
