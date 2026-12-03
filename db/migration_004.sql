-- Phase 1 cont.: city districts (ahya) and the 11 shiyakhat of Mahalla El-Kubra city.
-- Source 5: Arabic Wikipedia city article (secondary), citing 2018 census figures;
-- confirm against the gov entity page (source 2) when it is back online.
INSERT INTO sources(id,title,url,kind,checked_at) VALUES
 (5,'ويكيبيديا: المحلة الكبرى (مدينة) - الشياخات','https://ar.wikipedia.org/wiki/المحلة_الكبرى','secondary','2026-12-03')
ON CONFLICT (id) DO NOTHING;

INSERT INTO regions(parent_id,level,name_ar,name_norm,status,notes) VALUES
 (3,'district','حي أول المحلة الكبرى',ar_norm('حي أول المحلة الكبرى'),'reported_secondary','3 شياخات'),
 (3,'district','حي ثاني المحلة الكبرى',ar_norm('حي ثاني المحلة الكبرى'),'reported_secondary','4 شياخات'),
 (3,'district','حي ثالث المحلة الكبرى',ar_norm('حي ثالث المحلة الكبرى'),'reported_secondary','4 شياخات؛ وافقت لجنة الإسكان بمجلس الشيوخ على استحداثه 2022')
ON CONFLICT (parent_id,name_norm) DO NOTHING;

INSERT INTO regions(parent_id,level,name_ar,name_norm,status,notes)
SELECT d.id,'shiyakha',s.name,ar_norm(s.name),'reported_secondary',s.note
FROM (VALUES
 ('حي أول المحلة الكبرى','حسين سيد أحمد علي','46,324 نسمة (تعداد 2018)'),
 ('حي أول المحلة الكبرى','البرج','59,238 نسمة (تعداد 2018)'),
 ('حي أول المحلة الكبرى','ناصر','60,809 نسمة (تعداد 2018)'),
 ('حي ثاني المحلة الكبرى','مصطفى الأجرودي','25,940 نسمة (تعداد 2018)'),
 ('حي ثاني المحلة الكبرى','أحمد المنسى','10,419 نسمة (تعداد 2018)'),
 ('حي ثاني المحلة الكبرى','السبخاوي','4,910 نسمة (تعداد 2018)'),
 ('حي ثاني المحلة الكبرى','إمام الحسيني','216,598 نسمة (تعداد 2018) - أكثر الشياخات سكانًا'),
 ('حي ثالث المحلة الكبرى','المنسي سرحان','38,553 نسمة (تعداد 2018)'),
 ('حي ثالث المحلة الكبرى','عبد الحي شلبي','33,621 نسمة (تعداد 2018)'),
 ('حي ثالث المحلة الكبرى','التحرير','17,760 نسمة (تعداد 2018)'),
 ('حي ثالث المحلة الكبرى','محمد حسين السحلى','29,098 نسمة (تعداد 2018)')
) AS s(dname,name,note)
JOIN regions d ON d.name_ar=s.dname AND d.level='district' AND d.parent_id=3
ON CONFLICT (parent_id,name_norm) DO NOTHING;

INSERT INTO region_sources(region_id,source_id,checked_at)
SELECT r.id,5,'2026-12-03' FROM regions r
WHERE (r.parent_id=3 AND r.level='district')
   OR (r.level='shiyakha' AND r.parent_id IN (SELECT id FROM regions WHERE level='district' AND parent_id=3))
ON CONFLICT (region_id,source_id) DO NOTHING;

UPDATE regions SET notes='3 أحياء و11 شياخة محملة من مصدر ثانوي (ويكيبيديا، تعداد 2018) بانتظار تأكيد بوابة الغربية' WHERE id=3;
