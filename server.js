const{Pool}=require('pg'),path=require('path'),express=require('express'),make=require('./app');
const pool=new Pool({connectionString:process.env.DATABASE_URL,ssl:process.env.PGSSL==='1'?{rejectUnauthorized:false}:undefined});
module.exports=function build(pool,secret,base){const app=make(pool,secret);const outer=express();
 outer.disable('x-powered-by');
 outer.use((q,r,n)=>{r.set({'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.tile.openstreetmap.org"});n()});
 outer.get('/robots.txt',(q,r)=>r.type('text').send(`User-agent: *\nAllow: /\nDisallow: /api/admin\nSitemap: ${base}/sitemap.xml\n`));
 const escH=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
 const page=(title,desc,body,ld)=>`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escH(title)}</title><meta name="description" content="${escH(desc)}"><link rel="stylesheet" href="/style.css">${ld?`<script type="application/ld+json">${JSON.stringify(ld)}</script>`:''}</head><body><header class="top"><a class="logo" href="/">دليل المحلة الكبرى</a></header><main style="max-width:720px;margin:auto;padding:16px">${body}</main></body></html>`;
 const STXT={confirmed_official:'موثق من مصدر رسمي',reported_secondary:'وارد من مصدر ثانوي (قيد التحقق)',unverified:'غير موثق'};
 outer.get('/region/:id',async(q,r)=>{const id=parseInt(q.params.id);if(!id)return r.status(400).send('bad id');
  const x=await pool.query(`select r.id,r.level,r.name_ar,r.status,p.name_ar parent from regions r left join regions p on p.id=r.parent_id where r.id=$1 and r.level in('village','local_unit','city','district','shiyakha')`,[id]);
  if(!x.rows[0])return r.status(404).type('html').send(page('غير موجود','',`<h1>غير موجود</h1>`));
  const v=x.rows[0];const bz=await pool.query(`select id,name_ar,address from businesses where region_id=$1 and state='published' order by id limit 50`,[id]);
  const src=await pool.query(`select s.title,s.url from region_sources rs join sources s on s.id=rs.source_id where rs.region_id=$1`,[id]);
  const desc=`${v.name_ar}${v.parent?' - '+v.parent:''}، مركز المحلة الكبرى، محافظة الغربية. حالة التوثيق: ${STXT[v.status]||v.status}.`;
  r.type('html').send(page(`${v.name_ar} | دليل المحلة الكبرى`,desc,
   `<h1>${escH(v.name_ar)}</h1><p class="note">${escH(desc)}</p><p>مصدر البيانات: ${src.rows.length?src.rows.map(s=>`<a href="${escH(s.url)}">${escH(s.title)}</a>`).join('، '):'لا يوجد مصدر موثق بعد'}</p>${bz.rows.length?`<h2>الأنشطة والخدمات</h2><ul>${bz.rows.map(b=>`<li><a href="/business/${b.id}">${escH(b.name_ar)}</a>${b.address?' - '+escH(b.address):''}</li>`).join('')}</ul>`:'<p>لا توجد أنشطة منشورة في هذه المنطقة بعد.</p>'}<p><a href="/#/r/${v.id}">فتح الصفحة التفاعلية</a></p>`,
   {'@context':'https://schema.org','@type':'Place','name':v.name_ar,'containedInPlace':{'@type':'AdministrativeArea','name':'مركز المحلة الكبرى، الغربية'},'additionalProperty':{'@type':'PropertyValue','name':'verification','value':v.status}}))});
 outer.get('/business/:id',async(q,r)=>{const id=parseInt(q.params.id);if(!id)return r.status(400).send('bad id');
  const x=await pool.query(`select b.id,b.region_id,b.name_ar,b.description,b.address,b.phone,b.hours,b.verified,b.operating,rg.name_ar region_name,c.name_ar cat from businesses b join regions rg on rg.id=b.region_id left join categories c on c.id=b.category_id where b.id=$1 and b.state='published'`,[id]);
  if(!x.rows[0])return r.status(404).type('html').send(page('غير موجود','',`<h1>غير موجود</h1>`));
  const b=x.rows[0];const desc=`${b.name_ar}${b.cat?' ('+b.cat+')':''} في ${b.region_name}، المحلة الكبرى${b.address?' - '+b.address:''}`;
  r.type('html').send(page(`${b.name_ar} - ${b.region_name} | دليل المحلة الكبرى`,desc,
   `<h1>${escH(b.name_ar)}</h1><p class="note">${escH(b.cat||'')} - <a href="/region/${b.region_id}">${escH(b.region_name)}</a></p>${b.verified?'<p>نشاط موثق من إدارة الدليل</p>':''}${b.description?`<p>${escH(b.description)}</p>`:''}${b.address?`<p>العنوان: ${escH(b.address)}</p>`:''}${b.phone?`<p>الهاتف: <a href="tel:${escH(b.phone)}">${escH(b.phone)}</a></p>`:''}${b.hours?`<p>المواعيد: ${escH(b.hours)}</p>`:''}<p><a href="/#/b/${b.id}">فتح الصفحة التفاعلية</a></p>`,
   {'@context':'https://schema.org','@type':'LocalBusiness','name':b.name_ar,'address':b.address||undefined,'telephone':b.phone||undefined,'areaServed':b.region_name}))});
 outer.get('/sitemap.xml',async(q,r)=>{const x=await pool.query("select id from regions where level in('local_unit','village','district','shiyakha') order by id");
  const bz=await pool.query("select id from businesses where state='published' order by id");
  r.type('xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}/</loc></url>${x.rows.map(v=>`<url><loc>${base}/region/${v.id}</loc></url>`).join('')}${bz.rows.map(b=>`<url><loc>${base}/business/${b.id}</loc></url>`).join('')}</urlset>`)});
 outer.use(app);outer.use(express.static(path.join(__dirname,'public')));return outer};
async function boot(pool){const fs=require('fs');
 for(const f of ['db/migration_002.sql','db/coords_002.sql','db/migration_003.sql','db/migration_004.sql','db/migration_005.sql','db/migration_006.sql','db/migration_007.sql','db/migration_008.sql','db/migration_009.sql','db/migration_010.sql','db/migration_011.sql'])await pool.query(fs.readFileSync(path.join(__dirname,f),'utf8'));
 const e=process.env.ADMIN_EMAIL,h=process.env.ADMIN_PASSWORD_HASH;
 if(e&&h){const ins=await pool.query("insert into users(email,password_hash,role) values($1,$2,'super_admin') on conflict (email) do nothing returning id",[e,h]);
  await pool.query("update users set role='super_admin',role_id=(select id from roles where slug='super_admin') where email=$1",[e]);
  if(!ins.rows[0]&&process.env.FORCE_ADMIN_PASSWORD_RESET==='1')await pool.query("update users set password_hash=$2,must_change_password=true,status='active' where email=$1",[e,h]);}}
module.exports.boot=boot;
if(require.main===module){const secret=process.env.SESSION_SECRET;const base=process.env.PUBLIC_URL||'';
 boot(pool).then(()=>module.exports(pool,secret,base).listen(process.env.PORT||3000,()=>console.log('up'))).catch(e=>{console.error('boot failed',e.message);process.exit(1)})}
