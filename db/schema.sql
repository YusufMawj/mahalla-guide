CREATE TYPE verify_status AS ENUM ('confirmed_official','reported_secondary','unverified');
CREATE TYPE region_level AS ENUM ('governorate','markaz','city','district','local_unit','village','izba');
CREATE TYPE user_role AS ENUM ('super_admin','admin','village_editor','business_owner','moderator');
CREATE TYPE biz_state AS ENUM ('pending','published','rejected');
CREATE TABLE sources(id serial PRIMARY KEY,title text NOT NULL,url text NOT NULL UNIQUE,kind text NOT NULL,checked_at date NOT NULL);
CREATE TABLE regions(
 id serial PRIMARY KEY, parent_id int REFERENCES regions(id), level region_level NOT NULL,
 name_ar text NOT NULL, name_norm text NOT NULL, slug text UNIQUE,
 status verify_status NOT NULL DEFAULT 'unverified', notes text,
 UNIQUE(parent_id,name_norm));
CREATE TABLE region_sources(region_id int REFERENCES regions(id) ON DELETE CASCADE, source_id int REFERENCES sources(id), checked_at date NOT NULL, PRIMARY KEY(region_id,source_id));
CREATE TABLE users(id serial PRIMARY KEY,email text UNIQUE NOT NULL,password_hash text NOT NULL,role user_role NOT NULL);
CREATE TABLE user_regions(user_id int REFERENCES users(id) ON DELETE CASCADE, region_id int REFERENCES regions(id), PRIMARY KEY(user_id,region_id));
CREATE TABLE categories(id serial PRIMARY KEY,parent_id int REFERENCES categories(id),name_ar text NOT NULL,slug text UNIQUE NOT NULL);
CREATE TABLE businesses(id serial PRIMARY KEY,region_id int NOT NULL REFERENCES regions(id),category_id int REFERENCES categories(id),
 name_ar text NOT NULL,address text,phone text,state biz_state NOT NULL DEFAULT 'pending',
 data_origin text NOT NULL CHECK(data_origin IN('official','owner_submitted','community_submitted','editor')),
 source_note text,updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE audit_log(id bigserial PRIMARY KEY,at timestamptz DEFAULT now(),user_id int,table_name text,row_id int,action text,old jsonb,new jsonb);
-- audit trigger
CREATE FUNCTION audit() RETURNS trigger AS $$ BEGIN
 INSERT INTO audit_log(table_name,row_id,action,old,new) VALUES(TG_TABLE_NAME,COALESCE(NEW.id,OLD.id),TG_OP,
  CASE WHEN TG_OP<>'INSERT' THEN to_jsonb(OLD) END, CASE WHEN TG_OP<>'DELETE' THEN to_jsonb(NEW) END);
 RETURN COALESCE(NEW,OLD); END $$ LANGUAGE plpgsql;
CREATE TRIGGER a_biz AFTER INSERT OR UPDATE OR DELETE ON businesses FOR EACH ROW EXECUTE FUNCTION audit();
CREATE TRIGGER a_reg AFTER INSERT OR UPDATE OR DELETE ON regions FOR EACH ROW EXECUTE FUNCTION audit();
-- Arabic normalization
CREATE FUNCTION ar_norm(t text) RETURNS text AS $$ SELECT regexp_replace(translate(lower(t),'أإآىةؤئ','ااايهوي'),'[ًٌٍَُِّْـ\s]+','','g') $$ LANGUAGE sql IMMUTABLE;
-- village editors may edit a business only inside their assigned region subtree
CREATE FUNCTION can_edit_region(uid int, rid int) RETURNS boolean AS $$
 WITH RECURSIVE up(id,parent_id) AS (SELECT id,parent_id FROM regions WHERE id=rid UNION ALL SELECT r.id,r.parent_id FROM regions r JOIN up ON r.id=up.parent_id)
 SELECT EXISTS(SELECT 1 FROM users u WHERE u.id=uid AND u.role IN('super_admin','admin'))
  OR EXISTS(SELECT 1 FROM user_regions ur JOIN users u ON u.id=ur.user_id JOIN up ON up.id=ur.region_id WHERE ur.user_id=uid AND u.role IN('village_editor','moderator')) $$ LANGUAGE sql STABLE;
