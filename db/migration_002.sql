ALTER TABLE regions ADD COLUMN IF NOT EXISTS lat double precision, ADD COLUMN IF NOT EXISTS lon double precision, ADD COLUMN IF NOT EXISTS coord_note text;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS description text, ADD COLUMN IF NOT EXISTS whatsapp text, ADD COLUMN IF NOT EXISTS hours text,
 ADD COLUMN IF NOT EXISTS website text, ADD COLUMN IF NOT EXISTS lat double precision, ADD COLUMN IF NOT EXISTS lon double precision,
 ADD COLUMN IF NOT EXISTS operating text NOT NULL DEFAULT 'open' CHECK (operating IN ('open','temporarily_closed','closed')),
 ADD COLUMN IF NOT EXISTS verified boolean NOT NULL DEFAULT false;
INSERT INTO categories(name_ar,slug) VALUES
('التسوق والتجارة','shopping'),('المطاعم والأطعمة','food'),('الصحة والطب','health'),('الخدمات المهنية','professional'),
('الحرف والصيانة','crafts'),('التعليم','education'),('الخدمات العامة','public'),('العقارات والسيارات','realestate-cars'),('المجتمع والحياة المحلية','community')
ON CONFLICT (slug) DO NOTHING;
