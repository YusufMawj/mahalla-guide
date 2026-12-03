const express=require('express'),crypto=require('crypto'),rateLimit=require('express-rate-limit');
function hashPw(pw){const s=crypto.randomBytes(16).toString('hex');return s+':'+crypto.scryptSync(pw,s,64).toString('hex')}
function checkPw(pw,h){const[s,x]=h.split(':');const y=crypto.scryptSync(pw,s,64).toString('hex');return crypto.timingSafeEqual(Buffer.from(x),Buffer.from(y))}
module.exports=function make(pool,secret){
 if(!secret)throw new Error('SESSION_SECRET required');
 const app=express();app.disable('x-powered-by');app.use(express.json({limit:'50kb'}));
 const sign=p=>{const b=Buffer.from(JSON.stringify({...p,exp:Date.now()+8*3600e3})).toString('base64url');return b+'.'+crypto.createHmac('sha256',secret).update(b).digest('base64url')};
 const verify=t=>{try{const[b,m]=t.split('.');const e=crypto.createHmac('sha256',secret).update(b).digest('base64url');if(m.length!==e.length||!crypto.timingSafeEqual(Buffer.from(m),Buffer.from(e)))return null;const p=JSON.parse(Buffer.from(b,'base64url'));return p.exp>Date.now()?p:null}catch{return null}};
 const auth=(...roles)=>(req,res,next)=>{const p=verify((req.headers.authorization||'').replace('Bearer ',''));if(!p)return res.status(401).json({error:'unauthorized'});if(roles.length&&!roles.includes(p.role))return res.status(403).json({error:'forbidden'});req.user=p;next()};
 const loginLimit=rateLimit({windowMs:60e3,limit:5,standardHeaders:true,legacyHeaders:false});
 const subLimit=rateLimit({windowMs:60e3,limit:10});
 // public: geography
 app.get('/api/regions',async(req,res)=>{const{parent,level}=req.query;
  const r=await pool.query(`select id,parent_id,level,name_ar,status from regions where ($1::int is null or parent_id=$1) and ($2::text is null or level::text=$2) order by id`,[parent||null,level||null]);res.json(r.rows)});
 app.get('/api/regions/:id',async(req,res)=>{const id=parseInt(req.params.id);if(!id)return res.status(400).json({error:'bad id'});
  const r=await pool.query(`select r.id,r.level,r.name_ar,r.status,(select json_agg(json_build_object('title',s.title,'url',s.url,'checked_at',rs.checked_at)) from region_sources rs join sources s on s.id=rs.source_id where rs.region_id=r.id) sources from regions r where r.id=$1`,[id]);
  if(!r.rows[0])return res.status(404).json({error:'not found'});res.json(r.rows[0])});
 app.get('/api/search',async(req,res)=>{const q=String(req.query.q||'').slice(0,80);if(!q)return res.json({regions:[],businesses:[]});
  const like='%'+q.replace(/[%_\\]/g,'\\$&')+'%';
  const rg=await pool.query(`select id,level,name_ar,status from regions where name_norm like '%'||ar_norm($1)||'%' order by level,name_ar limit 20`,[q]);
  const bz=await pool.query(`select id,name_ar,region_id,address,phone from businesses where state='published' and ar_norm(name_ar) like '%'||ar_norm($1)||'%' limit 20`,[q]);
  res.json({regions:rg.rows,businesses:bz.rows,message:(rg.rows.length+bz.rows.length)?null:'لا توجد نتائج'})});
 app.get('/api/businesses',async(req,res)=>{const r=await pool.query(`select id,name_ar,region_id,address,phone,data_origin,updated_at,operating,verified from businesses where state='published' and ($1::int is null or region_id=$1) and ($2::int is null or category_id=$2) order by id limit 100`,[req.query.region||null,req.query.category||null]);res.json(r.rows)});
 // as-you-type suggestions: pg_trgm typo tolerance when available, LIKE fallback otherwise
 let hasTrgm;
 app.get('/api/search/suggest',async(req,res)=>{const q=String(req.query.q||'').trim().slice(0,60);if(q.length<2)return res.json([]);
  if(hasTrgm!==false)try{const r=await pool.query(`select id,name_ar,kind from (select id,name_ar,'region' kind,similarity(name_norm,ar_norm($1)) s from regions where level in('local_unit','village','city','district','shiyakha') and name_norm%ar_norm($1) union all select b.id,b.name_ar,'business',similarity(ar_norm(b.name_ar),ar_norm($1)) from businesses b where b.state='published' and ar_norm(b.name_ar)%ar_norm($1)) t order by t.s desc limit 8`,[q]);
   hasTrgm=true;return res.json(r.rows)}catch(e){if(e.code!=='42883')throw e;hasTrgm=false}
  const r=await pool.query(`select id,name_ar,kind from (select id,name_ar,'region' kind from regions where level in('local_unit','village','city','district','shiyakha') and name_norm like '%'||ar_norm($1)||'%' union all select id,name_ar,'business' from businesses where state='published' and ar_norm(name_ar) like '%'||ar_norm($1)||'%') t limit 8`,[q]);
  res.json(r.rows)});
 app.post('/api/auth/change-password',rateLimit({windowMs:60e3,limit:10,standardHeaders:true,legacyHeaders:false}),auth(),async(req,res)=>{const{old_password,new_password}=req.body||{};
  if(String(new_password||'').length<10)return res.status(400).json({error:'weak password'});
  const r=await pool.query('select password_hash from users where id=$1',[req.user.id]);
  if(!r.rows[0]||!checkPw(String(old_password||''),r.rows[0].password_hash))return res.status(401).json({error:'invalid credentials'});
  await pool.query('update users set password_hash=$1 where id=$2',[hashPw(String(new_password)),req.user.id]);res.json({ok:true})});
 // community submission: always pending
 app.post('/api/submissions',subLimit,async(req,res)=>{const{name_ar,region_id,address,phone,category_id,description}=req.body||{};
  if(!name_ar||typeof name_ar!=='string'||name_ar.length>120||!Number.isInteger(region_id))return res.status(400).json({error:'invalid'});
  const ok=await pool.query(`select 1 from regions where id=$1`,[region_id]);if(!ok.rowCount)return res.status(400).json({error:'unknown region'});
  const r=await pool.query(`insert into businesses(region_id,name_ar,address,phone,category_id,description,state,data_origin) values($1,$2,$3,$4,$5,$6,'pending','community_submitted') returning id,state`,[region_id,name_ar,address?String(address).slice(0,300):null,phone?String(phone).slice(0,30):null,Number.isInteger(category_id)?category_id:null,description?String(description).slice(0,1000):null]);res.status(201).json(r.rows[0])});
 app.post('/api/auth/login',loginLimit,async(req,res)=>{const{email,password}=req.body||{};
  const r=await pool.query('select id,password_hash,role from users where email=$1',[String(email||'')]);
  if(!r.rows[0]||!checkPw(String(password||''),r.rows[0].password_hash))return res.status(401).json({error:'invalid credentials'});
  res.json({token:sign({id:r.rows[0].id,role:r.rows[0].role})})});
 // moderation: scoped by region
 app.get('/api/admin/pending',auth('super_admin','admin','village_editor','moderator'),async(req,res)=>{
  const r=await pool.query(`select id,name_ar,region_id,address,phone from businesses where state='pending' and can_edit_region($1,region_id) order by id`,[req.user.id]);res.json(r.rows)});
 app.post('/api/admin/businesses/:id/:action',auth('super_admin','admin','village_editor','moderator'),async(req,res)=>{
  const st={approve:'published',reject:'rejected'}[req.params.action];if(!st)return res.status(400).json({error:'bad action'});
  const b=await pool.query('select region_id from businesses where id=$1',[parseInt(req.params.id)||0]);if(!b.rows[0])return res.status(404).json({error:'not found'});
  const ok=await pool.query('select can_edit_region($1,$2) ok',[req.user.id,b.rows[0].region_id]);if(!ok.rows[0].ok)return res.status(403).json({error:'outside your region'});
  await pool.query(`update businesses set state=$1,updated_at=now() where id=$2`,[st,req.params.id]);res.json({ok:true,state:st})});

 // ---- v1 additions: categories, business detail, map data, admin
 app.get('/api/categories',async(req,res)=>{res.json((await pool.query('select id,name_ar,slug from categories order by id')).rows)});
 app.get('/api/map',async(req,res)=>{const r=await pool.query(`select id,name_ar,status,lat,lon,coord_note from regions where level='village' and lat is not null order by id`);
  res.json({note:'مواضع تقريبية من مجموعة بيانات ثانوية وليست حدودًا إدارية ولا مواقع رسمية',points:r.rows,
   businesses:(await pool.query(`select id,name_ar,lat,lon from businesses where state='published' and lat is not null`)).rows})});
 app.get('/api/businesses/:id',async(req,res)=>{const id=parseInt(req.params.id);if(!id)return res.status(400).json({error:'bad id'});
  const r=await pool.query(`select b.id,b.name_ar,b.description,b.address,b.phone,b.whatsapp,b.hours,b.website,b.lat,b.lon,b.operating,b.verified,b.data_origin,b.updated_at,b.region_id,rg.name_ar region_name,c.name_ar category_name from businesses b join regions rg on rg.id=b.region_id left join categories c on c.id=b.category_id where b.id=$1 and b.state='published'`,[id]);
  if(!r.rows[0])return res.status(404).json({error:'not found'});res.json(r.rows[0])});
 const STAFF=['super_admin','admin','village_editor','moderator'];
 app.get('/api/admin/me',auth(...STAFF),async(req,res)=>{const r=await pool.query('select id,email,role from users where id=$1',[req.user.id]);res.json(r.rows[0])});
 const bizFields=b=>{const t=(v,n)=>v==null||v===''?null:String(v).slice(0,n);const num=v=>v==null||v===''||isNaN(+v)?null:+v;
  return{name_ar:t(b.name_ar,120),description:t(b.description,1000),address:t(b.address,300),phone:t(b.phone,30),whatsapp:t(b.whatsapp,30),hours:t(b.hours,200),website:t(b.website,200),lat:num(b.lat),lon:num(b.lon),category_id:Number.isInteger(b.category_id)?b.category_id:null,operating:['open','temporarily_closed','closed'].includes(b.operating)?b.operating:'open'}};
 app.post('/api/admin/businesses',auth(...STAFF),async(req,res)=>{const b=req.body||{};const f=bizFields(b);
  if(!f.name_ar||!Number.isInteger(b.region_id))return res.status(400).json({error:'invalid'});
  const ok=await pool.query('select can_edit_region($1,$2) ok',[req.user.id,b.region_id]);if(!ok.rows[0].ok)return res.status(403).json({error:'outside your region'});
  const r=await pool.query(`insert into businesses(region_id,category_id,name_ar,description,address,phone,whatsapp,hours,website,lat,lon,operating,state,data_origin,source_note) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'published','editor',$13) returning id`,[b.region_id,f.category_id,f.name_ar,f.description,f.address,f.phone,f.whatsapp,f.hours,f.website,f.lat,f.lon,f.operating,String(b.source_note||'').slice(0,300)||null]);
  res.status(201).json(r.rows[0])});
 app.patch('/api/admin/businesses/:id',auth(...STAFF),async(req,res)=>{const id=parseInt(req.params.id)||0;const b=await pool.query('select region_id from businesses where id=$1',[id]);
  if(!b.rows[0])return res.status(404).json({error:'not found'});
  const ok=await pool.query('select can_edit_region($1,$2) ok',[req.user.id,b.rows[0].region_id]);if(!ok.rows[0].ok)return res.status(403).json({error:'outside your region'});
  const f=bizFields(req.body||{});const verified=req.body&&typeof req.body.verified==='boolean'&&['super_admin','admin'].includes(req.user.role)?req.body.verified:null;
  await pool.query(`update businesses set name_ar=coalesce($2,name_ar),description=coalesce($3,description),address=coalesce($4,address),phone=coalesce($5,phone),whatsapp=coalesce($6,whatsapp),hours=coalesce($7,hours),website=coalesce($8,website),operating=$9,verified=coalesce($10,verified),updated_at=now() where id=$1`,[id,f.name_ar,f.description,f.address,f.phone,f.whatsapp,f.hours,f.website,f.operating,verified]);res.json({ok:true})});
 app.delete('/api/admin/businesses/:id',auth('super_admin','admin'),async(req,res)=>{await pool.query('delete from businesses where id=$1',[parseInt(req.params.id)||0]);res.json({ok:true})});
 app.get('/api/admin/businesses',auth(...STAFF),async(req,res)=>{const r=await pool.query(`select id,name_ar,region_id,state,operating,verified,data_origin from businesses where can_edit_region($1,region_id) order by id desc limit 200`,[req.user.id]);res.json(r.rows)});
 app.patch('/api/admin/regions/:id',auth('super_admin','admin'),async(req,res)=>{const st=req.body&&req.body.status;if(!['confirmed_official','reported_secondary','unverified'].includes(st))return res.status(400).json({error:'bad status'});
  await pool.query('update regions set status=$1,notes=coalesce($2,notes) where id=$3',[st,req.body.notes?String(req.body.notes).slice(0,300):null,parseInt(req.params.id)||0]);res.json({ok:true})});
 app.post('/api/admin/users',auth('super_admin'),async(req,res)=>{const{email,password,role,region_id}=req.body||{};
  if(!/^[^@\s]+@[^@\s]+$/.test(String(email))||String(password||'').length<10||!['admin','village_editor','business_owner','moderator'].includes(role))return res.status(400).json({error:'invalid'});
  const u=await pool.query('insert into users(email,password_hash,role) values($1,$2,$3) returning id',[email,hashPw(password),role]);
  if(Number.isInteger(region_id))await pool.query('insert into user_regions values($1,$2)',[u.rows[0].id,region_id]);res.status(201).json({id:u.rows[0].id})});
 app.get('/api/admin/audit',auth('super_admin','admin'),async(req,res)=>{res.json((await pool.query('select id,at,table_name,row_id,action from audit_log order by id desc limit 100')).rows)});
 app.get('/api/admin/export.csv',auth('super_admin','admin'),async(req,res)=>{const r=await pool.query(`select r.level,r.name_ar,p.name_ar parent,r.status from regions r left join regions p on p.id=r.parent_id order by r.id`);
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';res.type('text/csv').send('\ufeff'+'level,name_ar,parent,status\n'+r.rows.map(x=>[x.level,x.name_ar,x.parent,x.status].map(q).join(',')).join('\n'))});
 app.use((e,req,res,n)=>{console.error(e.message);res.status(500).json({error:'server error'})});
 return app};
module.exports.hashPw=hashPw;
