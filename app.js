const express=require('express'),crypto=require('crypto'),rateLimit=require('express-rate-limit');
function hashPw(pw){const s=crypto.randomBytes(16).toString('hex');return s+':'+crypto.scryptSync(pw,s,64).toString('hex')}
function checkPw(pw,h){const[s,x]=h.split(':');const y=crypto.scryptSync(pw,s,64).toString('hex');return crypto.timingSafeEqual(Buffer.from(x),Buffer.from(y))}
module.exports=function make(pool,secret){
 if(!secret)throw new Error('SESSION_SECRET required');
 const app=express();app.set('trust proxy',1);app.disable('x-powered-by');app.use('/api/admin/import/preview',express.json({limit:'10mb'}));app.use('/api/admin/import',express.json({limit:'30mb'}));app.use(express.json({limit:'50kb'}));
 const sign=p=>{const b=Buffer.from(JSON.stringify({...p,exp:Date.now()+8*3600e3})).toString('base64url');return b+'.'+crypto.createHmac('sha256',secret).update(b).digest('base64url')};
 const verify=t=>{try{const[b,m]=t.split('.');const e=crypto.createHmac('sha256',secret).update(b).digest('base64url');if(m.length!==e.length||!crypto.timingSafeEqual(Buffer.from(m),Buffer.from(e)))return null;const p=JSON.parse(Buffer.from(b,'base64url'));return p.exp>Date.now()?p:null}catch{return null}};
 const auth=(...roles)=>(req,res,next)=>{const p=verify((req.headers.authorization||'').replace('Bearer ',''));if(!p)return res.status(401).json({error:'unauthorized'});if(roles.length&&!roles.includes(p.role))return res.status(403).json({error:'forbidden'});req.user=p;next()};
 const loginLimit=rateLimit({windowMs:60e3,limit:+(process.env.LOGIN_RATE_LIMIT||5),standardHeaders:true,legacyHeaders:false});
 const subLimit=rateLimit({windowMs:60e3,limit:+(process.env.SUB_RATE_LIMIT||10)});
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
  await pool.query("update users set password_hash=$1,must_change_password=false,status=case when status='pending' then 'active' else status end where id=$2",[hashPw(String(new_password)),req.user.id]);res.json({ok:true})});
 // community submission: always pending
 app.post('/api/submissions',subLimit,async(req,res)=>{const{name_ar,region_id,address,phone,category_id,description}=req.body||{};
  if(!name_ar||typeof name_ar!=='string'||name_ar.length>120||!Number.isInteger(region_id))return res.status(400).json({error:'invalid'});
  const ok=await pool.query(`select 1 from regions where id=$1`,[region_id]);if(!ok.rowCount)return res.status(400).json({error:'unknown region'});
  const r=await pool.query(`insert into businesses(region_id,name_ar,address,phone,category_id,description,state,data_origin) values($1,$2,$3,$4,$5,$6,'pending','community_submitted') returning id,state`,[region_id,name_ar,address?String(address).slice(0,300):null,phone?String(phone).slice(0,30):null,Number.isInteger(category_id)?category_id:null,description?String(description).slice(0,1000):null]);res.status(201).json(r.rows[0])});
 app.post('/api/auth/login',loginLimit,async(req,res)=>{const{email,password}=req.body||{};
  const r=await pool.query('select id,password_hash,role,status,must_change_password from users where email=$1',[String(email||'')]);
  if(!r.rows[0]||!checkPw(String(password||''),r.rows[0].password_hash)){await pool.query("insert into audit_log(table_name,action,new,ip,result) values('auth','login_failed',$1,$2,'fail')",[JSON.stringify({email:String(email||'').slice(0,120)}),req.ip||null]).catch(()=>{});return res.status(401).json({error:'invalid credentials'})}
  if(r.rows[0].status==='suspended'){await pool.query("insert into audit_log(user_id,table_name,action,ip,result) values($1,'auth','login_blocked_suspended',$2,'fail')",[r.rows[0].id,req.ip||null]).catch(()=>{});return res.status(403).json({error:'account suspended'})}
  await pool.query('update users set last_login=now() where id=$1',[r.rows[0].id]);
  await pool.query("insert into audit_log(user_id,table_name,action,ip) values($1,'auth','login_ok',$2)",[r.rows[0].id,req.ip||null]).catch(()=>{});
  res.json({token:sign({id:r.rows[0].id,role:r.rows[0].role,mcp:r.rows[0].must_change_password||undefined})})});
 // ---- Phase 2: RBAC + admin management
 const LEGACY={super_admin:['*'],admin:['users.view','geo.view','geo.add_city','geo.edit_city','geo.delete_city','geo.add_village','geo.edit_village','geo.delete_village','geo.manage_districts','geo.import_export','biz.view','biz.add','biz.edit','biz.delete','biz.approve','biz.reject','biz.review','content.categories','content.images','content.business_data','content.pages','reports.audit','reports.export','reports.stats','system.settings','system.backups','activities.import','activities.import.preview','activities.import.execute','activities.import.update_existing','activities.import.rollback','activities.import.history','activities.export'],moderator:['biz.view','biz.review','biz.approve','biz.reject','reports.stats'],village_editor:['biz.view','biz.review','biz.approve','biz.reject','biz.add','biz.edit'],business_owner:[],viewer:['geo.view','biz.view','reports.stats'],custom:[]};
 const loadUser=async id=>(await pool.query('select id,email,name,role,role_id,status,must_change_password,extra_perms,denied_perms from users where id=$1',[id])).rows[0];
 const effPerms=async u=>{if(u.role==='super_admin')return new Set(['*']);let base=LEGACY[u.role]||[];
  if(u.role_id){const r=await pool.query('select perms from roles where id=$1',[u.role_id]);if(r.rows[0])base=r.rows[0].perms}
  return new Set([...base,...u.extra_perms].filter(p=>!u.denied_perms.includes(p)))};
 const NEED=p=>async(req,res,next)=>{const pl=verify((req.headers.authorization||'').replace('Bearer ',''));if(!pl)return res.status(401).json({error:'unauthorized'});
  const u=await loadUser(pl.id);if(!u)return res.status(401).json({error:'unauthorized'});
  if(u.status==='suspended')return res.status(403).json({error:'account suspended'});
  req.user={id:u.id,email:u.email,role:u.role};req.u=u;req.perms=await effPerms(u);
  if(p&&!req.perms.has(p)&&!req.perms.has('*'))return res.status(403).json({error:'forbidden'});next()};
 const hasP=(req,p)=>req.perms.has('*')||req.perms.has(p);
 const hasAny=(req,...ks)=>req.perms.has('*')||ks.some(k=>req.perms.has(k));
 const STATUSES=['confirmed_official','reported_secondary','unverified','under_review','rejected','needs_correction'];
 const CLD={cloud:process.env.CLOUDINARY_CLOUD_NAME||'',key:process.env.CLOUDINARY_API_KEY||'',secret:process.env.CLOUDINARY_API_SECRET||''};
 const MAX_IMGS=+(process.env.MAX_IMAGES||10),MAX_IMG_MB=+(process.env.MAX_IMAGE_MB||5);
 const IMG_FMTS=['jpg','jpeg','png','webp','heic','heif'];
 const cloudOk=()=>CLD.cloud&&CLD.key&&CLD.secret;
 const cldSign=o=>{const s=Object.keys(o).sort().map(k=>k+'='+o[k]).join('&');return crypto.createHash('sha1').update(s+CLD.secret).digest('hex')};
 const optUser=async req=>{const pl=verify((req.headers.authorization||'').replace('Bearer ',''));if(!pl)return null;const u=await loadUser(pl.id);if(!u||u.status==='suspended')return null;const perms=await effPerms(u);return{u,perms}};
 const canMedia=(pu,p)=>pu&&(pu.perms.has('*')||pu.perms.has(p));
 const logAct=async(req,table,rowId,action,details,result)=>{await pool.query('insert into audit_log(user_id,table_name,row_id,action,new,ip,result) values($1,$2,$3,$4,$5,$6,$7)',[req.user?req.user.id:null,table,rowId||null,action,details?JSON.stringify(details):null,req.ip||null,result||'ok']).catch(()=>{})};
 // moderation: scoped by region for non-staff roles
 app.get('/api/admin/pending',NEED('biz.review'),async(req,res)=>{
  const r=await pool.query(`select id,name_ar,region_id,address,phone from businesses where state='pending' and can_edit_region($1,region_id) order by id`,[req.user.id]);res.json(r.rows)});
 app.post('/api/admin/businesses/:id/:action',NEED(null),async(req,res)=>{
  const st={approve:'published',reject:'rejected'}[req.params.action];if(!st)return res.status(400).json({error:'bad action'});
  if(!hasP(req,st==='published'?'biz.approve':'biz.reject'))return res.status(403).json({error:'forbidden'});
  const b=await pool.query('select region_id from businesses where id=$1',[parseInt(req.params.id)||0]);if(!b.rows[0])return res.status(404).json({error:'not found'});
  const ok=await pool.query('select can_edit_region($1,$2) ok',[req.user.id,b.rows[0].region_id]);if(!ok.rows[0].ok)return res.status(403).json({error:'outside your region'});
  await pool.query(`update businesses set state=$1,updated_at=now() where id=$2`,[st,req.params.id]);
  if(st==='published')await pool.query("update activity_images set status='approved' where business_id=$1 and status='pending'",[parseInt(req.params.id)||0]).catch(()=>{});
  await logAct(req,'businesses',req.params.id,st==='published'?'approve':'reject',null);res.json({ok:true,state:st})});

 // categories, business detail, map data
 app.get('/api/categories',async(req,res)=>{res.json((await pool.query('select id,name_ar,slug from categories order by id')).rows)});
 app.get('/api/map',async(req,res)=>{const r=await pool.query(`select id,name_ar,status,lat,lon,coord_note from regions where level='village' and lat is not null order by id`);
  res.json({note:'مواضع تقريبية من مجموعة بيانات ثانوية وليست حدودًا إدارية ولا مواقع رسمية',points:r.rows,
   businesses:(await pool.query(`select id,name_ar,lat,lon from businesses where state='published' and lat is not null`)).rows})});
 app.get('/api/businesses/:id',async(req,res)=>{const id=parseInt(req.params.id);if(!id)return res.status(400).json({error:'bad id'});
  const r=await pool.query(`select b.id,b.name_ar,b.description,b.address,b.phone,b.whatsapp,b.hours,b.website,b.lat,b.lon,b.operating,b.verified,b.data_origin,b.updated_at,b.region_id,rg.name_ar region_name,c.name_ar category_name from businesses b join regions rg on rg.id=b.region_id left join categories c on c.id=b.category_id where b.id=$1 and b.state='published'`,[id]);
  if(!r.rows[0])return res.status(404).json({error:'not found'});
  const im=await pool.query("select id,url,alt_text,is_primary,display_order,width,height from activity_images where business_id=$1 and status='approved' order by is_primary desc,display_order,id",[id]).catch(()=>({rows:[]}));
  res.json({...r.rows[0],images:im.rows})});
 app.get('/api/admin/me',NEED(null),async(req,res)=>{res.json({id:req.u.id,email:req.u.email,name:req.u.name,role:req.u.role,role_id:req.u.role_id,status:req.u.status,must_change_password:req.u.must_change_password,perms:[...req.perms]})});
 const bizFields=b=>{const t=(v,n)=>v==null||v===''?null:String(v).slice(0,n);const num=v=>v==null||v===''||isNaN(+v)?null:+v;
  return{name_ar:t(b.name_ar,120),description:t(b.description,1000),address:t(b.address,300),phone:t(b.phone,30),whatsapp:t(b.whatsapp,30),hours:t(b.hours,200),website:t(b.website,200),lat:num(b.lat),lon:num(b.lon),category_id:Number.isInteger(b.category_id)?b.category_id:null,operating:['open','temporarily_closed','closed'].includes(b.operating)?b.operating:'open'}};
 app.post('/api/admin/businesses',NEED('biz.add'),async(req,res)=>{const b=req.body||{};const f=bizFields(b);
  if(!f.name_ar||!Number.isInteger(b.region_id))return res.status(400).json({error:'invalid'});
  const ok=await pool.query('select can_edit_region($1,$2) ok',[req.user.id,b.region_id]);if(!ok.rows[0].ok)return res.status(403).json({error:'outside your region'});
  const r=await pool.query(`insert into businesses(region_id,category_id,name_ar,description,address,phone,whatsapp,hours,website,lat,lon,operating,state,data_origin,source_note) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'published','editor',$13) returning id`,[b.region_id,f.category_id,f.name_ar,f.description,f.address,f.phone,f.whatsapp,f.hours,f.website,f.lat,f.lon,f.operating,String(b.source_note||'').slice(0,300)||null]);
  await logAct(req,'businesses',r.rows[0].id,'create',{name_ar:f.name_ar});res.status(201).json(r.rows[0])});
 app.patch('/api/admin/businesses/:id',NEED('biz.edit'),async(req,res)=>{const id=parseInt(req.params.id)||0;const b=await pool.query('select region_id from businesses where id=$1',[id]);
  if(!b.rows[0])return res.status(404).json({error:'not found'});
  const ok=await pool.query('select can_edit_region($1,$2) ok',[req.user.id,b.rows[0].region_id]);if(!ok.rows[0].ok)return res.status(403).json({error:'outside your region'});
  const f=bizFields(req.body||{});const verified=req.body&&typeof req.body.verified==='boolean'&&['super_admin','admin'].includes(req.user.role)?req.body.verified:null;
  await pool.query(`update businesses set name_ar=coalesce($2,name_ar),description=coalesce($3,description),address=coalesce($4,address),phone=coalesce($5,phone),whatsapp=coalesce($6,whatsapp),hours=coalesce($7,hours),website=coalesce($8,website),operating=$9,verified=coalesce($10,verified),updated_at=now() where id=$1`,[id,f.name_ar,f.description,f.address,f.phone,f.whatsapp,f.hours,f.website,f.operating,verified]);
  await logAct(req,'businesses',id,'update',null);res.json({ok:true})});
 app.delete('/api/admin/businesses/:id',NEED('biz.delete'),async(req,res)=>{const id=parseInt(req.params.id)||0;
  await pool.query('delete from businesses where id=$1',[id]);await logAct(req,'businesses',id,'delete',null);res.json({ok:true})});
 app.get('/api/admin/businesses',NEED('biz.view'),async(req,res)=>{const r=await pool.query(`select id,name_ar,region_id,state,operating,verified,data_origin from businesses where can_edit_region($1,region_id) order by id desc limit 200`,[req.user.id]);res.json(r.rows)});
 // geography management
 const geoPerm=(lvl,act)=>lvl==='city'?'geo.'+act+'_city':(lvl==='village'?'geo.'+act+'_village':'geo.manage_districts');
 const LEVELS=['city','district','shiyakha','local_unit','village','izba'];
 app.post('/api/admin/regions',NEED(null),async(req,res)=>{const{parent_id,level,name_ar,status,lat,lon,notes}=req.body||{};
  if(!LEVELS.includes(level)||typeof name_ar!=='string'||!name_ar.trim()||name_ar.length>120||!Number.isInteger(parent_id))return res.status(400).json({error:'invalid'});
  if(!hasAny(req,geoPerm(level,'add'),'villages.create','geography.manage'))return res.status(403).json({error:'forbidden'});
  const p=await pool.query('select id,level from regions where id=$1',[parent_id]);if(!p.rows[0])return res.status(400).json({error:'unknown parent'});
  const st=STATUSES.includes(status)?status:'unverified';
  try{const r=await pool.query('insert into regions(parent_id,level,name_ar,name_norm,status,lat,lon,notes) values($1,$2,$3,ar_norm($3),$4,$5,$6,$7) returning id,level,name_ar,status',
   [parent_id,level,name_ar.trim(),st,lat==null||isNaN(+lat)?null:+lat,lon==null||isNaN(+lon)?null:+lon,notes?String(notes).slice(0,300):null]);
   await logAct(req,'regions',r.rows[0].id,'create',{name_ar,level});res.status(201).json(r.rows[0])}catch(e){if(e.code==='23505')return res.status(409).json({error:'duplicate name in this area'});throw e}});
 app.patch('/api/admin/regions/:id',NEED(null),async(req,res)=>{const id=parseInt(req.params.id)||0;
  const cur=await pool.query('select * from regions where id=$1',[id]);if(!cur.rows[0])return res.status(404).json({error:'not found'});
  const b=req.body||{};const keys=Object.keys(b).filter(k=>b[k]!=null&&k!=='reason');
  const canEdit=hasAny(req,geoPerm(cur.rows[0].level,'edit'),'villages.edit','geography.manage');
  const canVerify=hasAny(req,'villages.verify','geography.manage');
  const onlyStatus=keys.every(k=>k==='status');
  if(!canEdit&&!(canVerify&&onlyStatus))return res.status(403).json({error:'forbidden'});
  const st=b.status;if(st&&!STATUSES.includes(st))return res.status(400).json({error:'bad status'});
  const nm=b.name_ar;if(nm!=null&&(typeof nm!=='string'||!nm.trim()||nm.length>120))return res.status(400).json({error:'bad name'});
  let pid=null;
  if(b.parent_id!=null){if(!canEdit)return res.status(403).json({error:'forbidden'});pid=parseInt(b.parent_id)||0;if(pid===id)return res.status(400).json({error:'cannot parent to self'});
   const p=await pool.query('select id,parent_id from regions where id=$1',[pid]);if(!p.rows[0])return res.status(400).json({error:'unknown parent'});
   let anc=pid,depth=0;while(anc&&depth++<12){if(anc===id)return res.status(400).json({error:'circular parent'});anc=(await pool.query('select parent_id from regions where id=$1',[anc])).rows[0]?.parent_id}}
  const reason=b.reason?String(b.reason).slice(0,300):null;
  const oldRow=cur.rows[0];
  try{await pool.query(`update regions set status=coalesce($2,status),notes=coalesce($3,notes),name_ar=coalesce($4,name_ar),name_norm=coalesce(ar_norm($4),name_norm),lat=coalesce($5,lat),lon=coalesce($6,lon),alt_name=coalesce($7,alt_name),source_name=coalesce($8,source_name),source_url=coalesce($9,source_url),parent_id=coalesce($10,parent_id) where id=$1`,
   [id,st||null,b.notes?String(b.notes).slice(0,300):null,nm?nm.trim():null,b.lat==null||isNaN(+b.lat)?null:+b.lat,b.lon==null||isNaN(+b.lon)?null:+b.lon,b.alt_name?String(b.alt_name).slice(0,120):null,b.source_name?String(b.source_name).slice(0,200):null,b.source_url?String(b.source_url).slice(0,400):null,pid])}catch(e){if(e.code==='23505')return res.status(409).json({error:'duplicate name in this area'});throw e}
  const nw=await pool.query('select * from regions where id=$1',[id]);
  await pool.query('insert into region_history(region_id,changed_by,reason,old,new) values($1,$2,$3,$4,$5)',[id,req.u.id,reason,oldRow,nw.rows[0]]);
  await logAct(req,'regions',id,'update',{status:st,name_ar:nm,reason});res.json({ok:true})});
 app.delete('/api/admin/regions/:id',NEED(null),async(req,res)=>{const id=parseInt(req.params.id)||0;
  const cur=await pool.query('select id,level,name_ar from regions where id=$1',[id]);if(!cur.rows[0])return res.status(404).json({error:'not found'});
  if(!hasAny(req,geoPerm(cur.rows[0].level,'delete'),'villages.delete','geography.manage'))return res.status(403).json({error:'forbidden'});
  const kids=await pool.query('select count(*) c from regions where parent_id=$1',[id]);
  const biz=await pool.query('select count(*) c from businesses where region_id=$1',[id]);
  if(+kids.rows[0].c||+biz.rows[0].c)return res.status(409).json({error:'has children or businesses',children:+kids.rows[0].c,businesses:+biz.rows[0].c});
  await pool.query('delete from regions where id=$1',[id]);await logAct(req,'regions',id,'delete',{name_ar:cur.rows[0].name_ar});res.json({ok:true})});
 // region change history / undo / merge / bulk review (phase B)
 app.get('/api/admin/regions/:id',NEED(null),async(req,res)=>{const id=parseInt(req.params.id)||0;
  if(!hasAny(req,'geo.view','villages.view','geography.manage'))return res.status(403).json({error:'forbidden'});
  const r=await pool.query('select * from regions where id=$1',[id]);if(!r.rows[0])return res.status(404).json({error:'not found'});res.json(r.rows[0])});
 app.get('/api/admin/regions/:id/history',NEED(null),async(req,res)=>{const id=parseInt(req.params.id)||0;
  if(!hasAny(req,'geo.view','villages.view','geography.manage'))return res.status(403).json({error:'forbidden'});
  const r=await pool.query(`select h.id,h.changed_at,h.reason,h.old,h.new,u.email user_email,u.name user_name from region_history h left join users u on u.id=h.changed_by where h.region_id=$1 order by h.id desc limit 50`,[id]);res.json(r.rows)});
 app.post('/api/admin/regions/:id/undo',NEED(null),async(req,res)=>{const id=parseInt(req.params.id)||0;
  const cur=await pool.query('select * from regions where id=$1',[id]);if(!cur.rows[0])return res.status(404).json({error:'not found'});
  if(!hasAny(req,geoPerm(cur.rows[0].level,'edit'),'villages.edit','geography.manage'))return res.status(403).json({error:'forbidden'});
  const h=await pool.query('select * from region_history where region_id=$1 order by id desc limit 1',[id]);
  if(!h.rows[0])return res.status(404).json({error:'no history'});
  const o=h.rows[0].old;
  try{await pool.query('update regions set name_ar=$2,name_norm=ar_norm($2),alt_name=$3,status=$4,lat=$5,lon=$6,notes=$7,source_name=$8,source_url=$9,parent_id=$10 where id=$1',
   [id,o.name_ar,o.alt_name||null,o.status,o.lat,o.lon,o.notes||null,o.source_name||null,o.source_url||null,o.parent_id])}catch(e){if(e.code==='23505')return res.status(409).json({error:'undo would duplicate a name'});throw e}
  const nw=await pool.query('select * from regions where id=$1',[id]);
  await pool.query('insert into region_history(region_id,changed_by,reason,old,new) values($1,$2,$3,$4,$5)',[id,req.u.id,'تراجع عن آخر تعديل',cur.rows[0],nw.rows[0]]);
  await logAct(req,'regions',id,'undo',{restored_from:h.rows[0].id});res.json({ok:true})});
 app.post('/api/admin/regions/merge',NEED(null),async(req,res)=>{const{source_id,target_id,confirm}=req.body||{};
  const sid=parseInt(source_id)||0,tid=parseInt(target_id)||0;
  if(!sid||!tid||sid===tid)return res.status(400).json({error:'bad ids'});
  if(!hasAny(req,'villages.merge','geography.manage'))return res.status(403).json({error:'forbidden'});
  const src=await pool.query('select * from regions where id=$1',[sid]),tgt=await pool.query('select * from regions where id=$1',[tid]);
  if(!src.rows[0]||!tgt.rows[0])return res.status(404).json({error:'not found'});
  const kids=await pool.query('select count(*) c from regions where parent_id=$1',[sid]);
  const biz=await pool.query('select count(*) c from businesses where region_id=$1',[sid]);
  if(confirm!=='YES')return res.json({preview:true,source:src.rows[0].name_ar,target:tgt.rows[0].name_ar,children:+kids.rows[0].c,businesses:+biz.rows[0].c});
  await pool.query('update regions set parent_id=$2 where parent_id=$1',[sid,tid]);
  await pool.query('update businesses set region_id=$2 where region_id=$1',[sid,tid]);
  await pool.query('insert into region_history(region_id,changed_by,reason,old,new) values($1,$2,$3,$4,$5)',[tid,req.u.id,'دمج سجل مكرر: '+src.rows[0].name_ar,tgt.rows[0],(await pool.query('select * from regions where id=$1',[tid])).rows[0]]);
  await pool.query('delete from regions where id=$1',[sid]);
  await logAct(req,'regions',tid,'merge',{source_id:sid,source_name:src.rows[0].name_ar,children:+kids.rows[0].c,businesses:+biz.rows[0].c});res.json({ok:true,moved_children:+kids.rows[0].c,moved_businesses:+biz.rows[0].c})});
 app.post('/api/admin/regions/bulk-status',NEED(null),async(req,res)=>{const{ids,status,reason}=req.body||{};
  if(!Array.isArray(ids)||!ids.length||ids.length>500||!STATUSES.includes(status))return res.status(400).json({error:'invalid'});
  if(!hasAny(req,'villages.verify','villages.edit','geography.manage'))return res.status(403).json({error:'forbidden'});
  const out=[];
  for(const raw of ids){const id=parseInt(raw)||0;const cur=await pool.query('select * from regions where id=$1',[id]);
   if(!cur.rows[0]){out.push({id,ok:false,error:'not found'});continue}
   if(!hasAny(req,geoPerm(cur.rows[0].level,'edit'),'villages.edit','villages.verify','geography.manage')){out.push({id,ok:false,error:'forbidden'});continue}
   await pool.query('update regions set status=$2 where id=$1',[id,status]);
   const nw=await pool.query('select * from regions where id=$1',[id]);
   await pool.query('insert into region_history(region_id,changed_by,reason,old,new) values($1,$2,$3,$4,$5)',[id,req.u.id,reason?String(reason).slice(0,300):'تغيير حالة جماعي',cur.rows[0],nw.rows[0]]);
   out.push({id,ok:true})}
  await logAct(req,'regions',null,'bulk_status',{status,count:out.filter(o=>o.ok).length,reason});res.json({results:out})});
 app.get('/api/admin/regions-review',NEED(null),async(req,res)=>{
  if(!hasAny(req,'geo.view','villages.view','geography.manage'))return res.status(403).json({error:'forbidden'});
  const cols='id,parent_id,level,name_ar,alt_name,status,lat,lon,source_name,notes';
  const q=async w=>(await pool.query(`select ${cols} from regions where ${w} order by level,id limit 300`)).rows;
  const dups=await pool.query(`select name_norm,array_agg(id) ids,array_agg(name_ar) names,count(*) c from regions group by name_norm having count(*)>1 order by c desc limit 50`);
  res.json({unverified:await q("status='unverified'"),under_review:await q("status='under_review'"),needs_correction:await q("status='needs_correction'"),no_source:await q('source_name is null'),no_coords:await q('lat is null'),duplicates:dups.rows})});
 // stats
 app.get('/api/admin/stats',NEED('reports.stats'),async(req,res)=>{const g=async q=>(await pool.query(q)).rows;
  const[rl,bs,us,pend]=await Promise.all([g('select level,count(*) c from regions group by level'),g('select state,count(*) c from businesses group by state'),g("select status,count(*) c from users group by status"),g("select count(*) c from businesses where state='pending'")]);
  res.json({regions:rl,businesses:bs,users:us,pending:+pend[0].c})});
 // CSV import/export (geo.import_export / reports.export)
 app.post('/api/admin/import/regions',NEED(null),async(req,res)=>{if(!hasAny(req,'geo.import_export','villages.import','geography.manage'))return res.status(403).json({error:'forbidden'});const csv=String((req.body||{}).csv||'');if(!csv.trim())return res.status(400).json({error:'empty'});
  const out={inserted:0,skipped:0,errors:[]};
  for(const[line,i]of csv.split(/\r?\n/).map((l,i)=>[l,i+1])){if(!line.trim()||i===1&&/parent_id/i.test(line))continue;
   const c=line.split(',').map(x=>x.trim());const[pid,lvl,nm,st]=[parseInt(c[0]),c[1],c[2],c[3]];
   if(!Number.isInteger(pid)||!LEVELS.includes(lvl)||!nm){out.errors.push({line:i,error:'bad row'});continue}
   try{await pool.query('insert into regions(parent_id,level,name_ar,name_norm,status,notes) values($1,$2,$3,ar_norm($3),$4,$5)',[pid,lvl,nm.slice(0,120),['confirmed_official','reported_secondary','unverified'].includes(st)?st:'unverified',(c[4]||'').slice(0,300)||null]);out.inserted++}
   catch(e){if(e.code==='23505')out.skipped++;else if(e.code==='23503')out.errors.push({line:i,error:'unknown parent'});else throw e}}
  await logAct(req,'regions',null,'import',out);res.json(out)});
 app.get('/api/admin/export-businesses.csv',NEED('reports.export'),async(req,res)=>{const r=await pool.query(`select b.id,rg.name_ar region,c.name_ar category,b.name_ar,b.address,b.phone,b.state,b.verified,b.data_origin from businesses b join regions rg on rg.id=b.region_id left join categories c on c.id=b.category_id order by b.id`);
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';res.type('text/csv').send('\ufeff'+'id,region,category,name_ar,address,phone,state,verified,data_origin\n'+r.rows.map(x=>[x.id,x.region,x.category,x.name_ar,x.address,x.phone,x.state,x.verified,x.data_origin].map(q).join(',')).join('\n'))});
 app.get('/api/admin/export.csv',NEED('reports.export'),async(req,res)=>{const r=await pool.query(`select r.id,r.level,r.name_ar,p.name_ar parent,r.status from regions r left join regions p on p.id=r.parent_id order by r.id`);
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';res.type('text/csv').send('\ufeff'+'id,level,name_ar,parent,status\n'+r.rows.map(x=>[x.id,x.level,x.name_ar,x.parent,x.status].map(q).join(',')).join('\n'))});
 // permission catalog for the UI
 const CATALOG=[['users.view','مشاهدة المستخدمين'],['users.add','إضافة مستخدم'],['users.edit','تعديل المستخدمين'],['users.delete','حذف المستخدمين'],['users.roles','إدارة الأدوار والصلاحيات'],
  ['geo.view','مشاهدة المناطق'],['geo.add_city','إضافة مدينة'],['geo.edit_city','تعديل مدينة'],['geo.delete_city','حذف مدينة'],['geo.add_village','إضافة قرية'],['geo.edit_village','تعديل قرية'],['geo.delete_village','حذف قرية'],['geo.manage_districts','إدارة الأحياء والعزب والتوابع'],['geo.import_export','استيراد وتصدير البيانات الجغرافية'],
  ['biz.view','مشاهدة الأنشطة'],['biz.add','إضافة نشاط'],['biz.edit','تعديل نشاط'],['biz.delete','حذف نشاط'],['biz.approve','اعتماد الأنشطة'],['biz.reject','رفض الأنشطة'],['biz.review','مراجعة الأنشطة المعلقة'],
  ['content.categories','إدارة التصنيفات'],['content.images','إدارة الصور'],['content.business_data','إدارة بيانات الأنشطة'],['content.pages','إدارة الصفحات والمحتوى'],
  ['villages.view','مشاهدة القرى والمناطق'],['villages.create','إضافة قرية أو منطقة'],['villages.edit','تعديل بيانات القرى'],['villages.delete','حذف قرية أو منطقة'],['villages.verify','تغيير حالة التوثيق'],['villages.merge','دمج السجلات المكررة'],['villages.import','استيراد بيانات القرى'],['villages.export','تصدير بيانات القرى'],['geography.manage','الإدارة الكاملة للجغرافيا'],['reports.audit','مشاهدة سجل التدقيق'],['reports.export','تصدير التقارير'],['reports.stats','مشاهدة إحصائيات النظام'],
  ['media.view','مشاهدة صور الأنشطة'],['media.review','اعتماد أو رفض الصور'],['media.edit','ترتيب الصور وتحديد الرئيسية'],['media.delete','حذف الصور'],
 ['activities.import','استيراد الأنشطة بالجملة'],['activities.import.preview','معاينة ملف الاستيراد'],['activities.import.execute','تنفيذ الاستيراد'],['activities.import.update_existing','تحديث الأنشطة الموجودة أثناء الاستيراد'],['activities.import.rollback','التراجع عن استيراد'],['activities.import.history','سجل عمليات الاستيراد'],['activities.export','تصدير الأنشطة'],
  ['system.settings','إدارة الإعدادات'],['system.backups','إدارة النسخ الاحتياطية'],['system.permissions','إدارة الصلاحيات العامة']];
 app.get('/api/admin/permissions',NEED(null),async(req,res)=>{res.json(CATALOG.map(([key,label_ar])=>({key,label_ar})))});
 // roles CRUD
 app.get('/api/admin/roles',NEED(null),async(req,res)=>{if(!hasP(req,'users.view')&&!hasP(req,'users.roles'))return res.status(403).json({error:'forbidden'});
  res.json((await pool.query('select id,slug,name_ar,perms,is_system from roles order by id')).rows)});
 app.post('/api/admin/roles',NEED('users.roles'),async(req,res)=>{const{slug,name_ar,perms}=req.body||{};
  if(!/^[a-z][a-z0-9_]{1,30}$/.test(String(slug))||typeof name_ar!=='string'||!name_ar.trim()||!Array.isArray(perms))return res.status(400).json({error:'invalid'});
  const ok=perms.filter(p=>CATALOG.some(c=>c[0]===p));
  if(!hasP(req,'*')&&ok.some(p=>!req.perms.has(p)))return res.status(403).json({error:'cannot grant above your own permissions'});
  try{const r=await pool.query('insert into roles(slug,name_ar,perms) values($1,$2,$3) returning id',[slug,name_ar.trim().slice(0,80),ok]);
   await logAct(req,'roles',r.rows[0].id,'create',{slug});res.status(201).json(r.rows[0])}catch(e){if(e.code==='23505')return res.status(409).json({error:'duplicate slug'});throw e}});
 app.patch('/api/admin/roles/:id',NEED('users.roles'),async(req,res)=>{const id=parseInt(req.params.id)||0;
  const cur=await pool.query('select slug from roles where id=$1',[id]);if(!cur.rows[0])return res.status(404).json({error:'not found'});
  if(cur.rows[0].slug==='super_admin')return res.status(403).json({error:'super_admin role is protected'});
  const perms=Array.isArray(req.body.perms)?req.body.perms.filter(p=>CATALOG.some(c=>c[0]===p)):null;
  if(perms&&!hasP(req,'*')&&perms.some(p=>!req.perms.has(p)))return res.status(403).json({error:'cannot grant above your own permissions'});
  await pool.query('update roles set name_ar=coalesce($2,name_ar),perms=coalesce($3,perms) where id=$1',[id,req.body.name_ar?String(req.body.name_ar).slice(0,80):null,perms]);
  await logAct(req,'roles',id,'update',{perms});res.json({ok:true})});
 app.delete('/api/admin/roles/:id',NEED('users.roles'),async(req,res)=>{const id=parseInt(req.params.id)||0;
  const cur=await pool.query('select slug,is_system from roles where id=$1',[id]);if(!cur.rows[0])return res.status(404).json({error:'not found'});
  if(cur.rows[0].is_system)return res.status(403).json({error:'system role'});
  const used=await pool.query('select count(*) c from users where role_id=$1',[id]);if(+used.rows[0].c)return res.status(409).json({error:'role in use'});
  await pool.query('delete from roles where id=$1',[id]);await logAct(req,'roles',id,'delete',{slug:cur.rows[0].slug});res.json({ok:true})});
 // admin users management
 const pubUser=u=>({id:u.id,email:u.email,name:u.name,role:u.role,role_id:u.role_id,status:u.status,must_change_password:u.must_change_password,created_at:u.created_at,last_login:u.last_login,extra_perms:u.extra_perms,denied_perms:u.denied_perms});
 app.get('/api/admin/users',NEED('users.view'),async(req,res)=>{res.json((await pool.query('select id,email,name,role,role_id,status,must_change_password,created_at,last_login,extra_perms,denied_perms from users order by id')).rows.map(pubUser))});
 app.post('/api/admin/users',NEED('users.add'),async(req,res)=>{const{email,password,role_id,name,region_id}=req.body||{};
  if(!/^[^@\s]+@[^@\s]+$/.test(String(email))||String(password||'').length<10)return res.status(400).json({error:'invalid'});
  let roleEnum='custom';
  if(Number.isInteger(role_id)){const rr=await pool.query('select slug from roles where id=$1',[role_id]);if(!rr.rows[0])return res.status(400).json({error:'unknown role'});
   if(rr.rows[0].slug==='super_admin'&&!hasP(req,'*'))return res.status(403).json({error:'only super_admin grants super_admin'});
   roleEnum={super_admin:'super_admin',admin:'admin',moderator:'moderator'}[rr.rows[0].slug]||'custom'}
  try{const u=await pool.query("insert into users(email,password_hash,role,role_id,name,status,must_change_password) values($1,$2,$3,$4,$5,'pending',true) returning id",[email,hashPw(String(password)),roleEnum,Number.isInteger(role_id)?role_id:null,name?String(name).slice(0,120):null]);
   if(Number.isInteger(region_id))await pool.query('insert into user_regions values($1,$2)',[u.rows[0].id,region_id]);
   await logAct(req,'users',u.rows[0].id,'create',{email,role_id});res.status(201).json({id:u.rows[0].id})}catch(e){if(e.code==='23505')return res.status(409).json({error:'duplicate email'});throw e}});
 app.patch('/api/admin/users/:id',NEED('users.edit'),async(req,res)=>{const id=parseInt(req.params.id)||0;
  const t=await loadUser(id);if(!t)return res.status(404).json({error:'not found'});
  const b=req.body||{};
  if(id===req.user.id&&(b.status==='suspended'||(b.role_enum&&b.role_enum!=='super_admin'&&t.role==='super_admin')))return res.status(400).json({error:'cannot suspend or demote yourself'});
  if(t.role==='super_admin'&&(b.status==='suspended'||b.role_enum&&b.role_enum!=='super_admin')){
   const c=await pool.query("select count(*) c from users where role='super_admin' and status='active' and id<>$1",[id]);if(+c.rows[0].c<1)return res.status(400).json({error:'cannot remove the last active super_admin'})}
  let newRoleId=b.role_id===undefined?undefined:(b.role_id===null?null:(Number.isInteger(b.role_id)?b.role_id:NaN));
  if(newRoleId!==undefined&&Number.isNaN(newRoleId))return res.status(400).json({error:'bad role_id'});
  if(Number.isInteger(newRoleId)){const rr=await pool.query('select slug from roles where id=$1',[newRoleId]);if(!rr.rows[0])return res.status(400).json({error:'unknown role'});
   if(rr.rows[0].slug==='super_admin'&&!hasP(req,'*'))return res.status(403).json({error:'only super_admin grants super_admin'})}
  const extra=Array.isArray(b.extra_perms)?b.extra_perms.filter(p=>CATALOG.some(c=>c[0]===p)):null;
  const denied=Array.isArray(b.denied_perms)?b.denied_perms.filter(p=>CATALOG.some(c=>c[0]===p)):null;
  if(!hasP(req,'*')&&[...(extra||[])].some(p=>!req.perms.has(p)))return res.status(403).json({error:'cannot grant above your own permissions'});
  const newEnum=newRoleId===undefined?null:(newRoleId===null?'custom':(await pool.query('select slug from roles where id=$1',[newRoleId])).rows[0].slug);
  const enumMap={super_admin:'super_admin',admin:'admin',moderator:'moderator'};
  await pool.query('update users set name=coalesce($2,name),status=coalesce($3,status),role_id=case when $4::int is null and $5 then null else coalesce($4,role_id) end,role=coalesce($6,role),extra_perms=coalesce($7,extra_perms),denied_perms=coalesce($8,denied_perms) where id=$1',
   [id,b.name?String(b.name).slice(0,120):null,['active','suspended','pending'].includes(b.status)?b.status:null,Number.isInteger(newRoleId)?newRoleId:null,newRoleId===null,newEnum?(enumMap[newEnum]||'custom'):null,extra,denied]);
  if(Number.isInteger(b.region_id)){await pool.query('insert into user_regions values($1,$2) on conflict do nothing',[id,b.region_id])}
  await logAct(req,'users',id,'update',{status:b.status,role_id:newRoleId,extra_perms:extra,denied_perms:denied});res.json({ok:true})});
 app.post('/api/admin/users/:id/reset-password',NEED('users.edit'),async(req,res)=>{const id=parseInt(req.params.id)||0;
  const t=await loadUser(id);if(!t)return res.status(404).json({error:'not found'});
  const tmp=(require('crypto').randomBytes(9).toString('base64url'));
  await pool.query("update users set password_hash=$1,must_change_password=true,status='pending' where id=$2",[hashPw(tmp),id]);
  await logAct(req,'users',id,'reset_password',null);res.json({temp_password:tmp})});
 app.delete('/api/admin/users/:id',NEED('users.delete'),async(req,res)=>{const id=parseInt(req.params.id)||0;
  if((req.body||{}).confirm!=='YES')return res.status(400).json({error:'confirm YES required'});
  if(id===req.user.id)return res.status(400).json({error:'cannot delete yourself'});
  const t=await loadUser(id);if(!t)return res.status(404).json({error:'not found'});
  if(t.role==='super_admin'){const c=await pool.query("select count(*) c from users where role='super_admin' and status='active' and id<>$1",[id]);if(+c.rows[0].c<1)return res.status(400).json({error:'cannot delete the last active super_admin'})}
  await pool.query('delete from users where id=$1',[id]);await logAct(req,'users',id,'delete',{email:t.email});res.json({ok:true})});
 // audit (read-only for every role; no endpoint may modify it)
 app.get('/api/admin/audit',NEED('reports.audit'),async(req,res)=>{const r=await pool.query('select a.id,a.at,a.table_name,a.row_id,a.action,a.result,a.ip,u.email user_email,u.name user_name from audit_log a left join users u on u.id=a.user_id order by a.id desc limit 200');res.json(r.rows)});
 app.use((e,req,res,n)=>{console.error(e.message);res.status(500).json({error:'server error'})});
 // ---- Phase C: activity images (media) ----
 app.post('/api/uploads/sign',subLimit,async(req,res)=>{
  if(!cloudOk())return res.status(503).json({error:'media storage not configured'});
  const bid=parseInt((req.body||{}).business_id)||0;if(!bid)return res.status(400).json({error:'business_id required'});
  const b=await pool.query('select id,state from businesses where id=$1',[bid]);if(!b.rows[0])return res.status(404).json({error:'unknown business'});
  const pu=await optUser(req);const admin=canMedia(pu,'media.edit');
  if(b.rows[0].state==='published'&&!admin)return res.status(403).json({error:'published businesses accept images via admin only'});
  const c=await pool.query("select count(*) c from activity_images where business_id=$1 and status<>'rejected'",[bid]);
  const remaining=MAX_IMGS-+c.rows[0].c;if(remaining<=0)return res.status(400).json({error:'max images reached',max:MAX_IMGS});
  const ts=Math.floor(Date.now()/1000),folder='mahalla/biz_'+bid;
  res.json({cloud:CLD.cloud,key:CLD.key,timestamp:ts,folder,signature:cldSign({folder,timestamp:ts}),remaining,max_bytes:MAX_IMG_MB*1048576,formats:IMG_FMTS})});
 const regImage=async(req,res,adminMode)=>{
  if(!cloudOk())return res.status(503).json({error:'media storage not configured'});
  const bid=parseInt(req.params.id)||0;const b=await pool.query('select id,state from businesses where id=$1',[bid]);if(!b.rows[0])return res.status(404).json({error:'unknown business'});
  const pu=await optUser(req);const admin=canMedia(pu,'media.edit');
  if(adminMode&&!admin)return res.status(403).json({error:'forbidden'});
  if(b.rows[0].state==='published'&&!admin)return res.status(403).json({error:'published businesses accept images via admin only'});
  const{public_id,url,bytes,format,width,height,alt_text}=req.body||{};
  if(typeof public_id!=='string'||!new RegExp('^mahalla/biz_'+bid+'/[\\w-]+$').test(public_id))return res.status(400).json({error:'bad public_id'});
  if(typeof url!=='string'||!url.startsWith('https://res.cloudinary.com/'+CLD.cloud+'/'))return res.status(400).json({error:'bad url'});
  if(!IMG_FMTS.includes(String(format||'').toLowerCase()))return res.status(400).json({error:'unsupported format'});
  if(bytes&&+bytes>MAX_IMG_MB*1048576)return res.status(400).json({error:'file too large'});
  const c=await pool.query("select count(*) c from activity_images where business_id=$1 and status<>'rejected'",[bid]);
  if(+c.rows[0].c>=MAX_IMGS)return res.status(400).json({error:'max images reached',max:MAX_IMGS});
  const r=await pool.query(`insert into activity_images(business_id,public_id,url,format,bytes,width,height,alt_text,is_primary,display_order,uploaded_by,uploader_label,status)
   values($1,$2,$3,$4,$5,$6,$7,$8,$9,coalesce((select max(display_order)+1 from activity_images where business_id=$1),0),$10,$11,$12) returning id,url,is_primary,status`,
   [bid,public_id,url,String(format).toLowerCase(),bytes?+bytes:null,width?+width:null,height?+height:null,alt_text?String(alt_text).slice(0,200):null,+c.rows[0].c===0,admin?pu.u.id:null,admin?null:'community',admin?'approved':'pending']);
  await logAct(req,'activity_images',r.rows[0].id,'create',{business_id:bid});res.status(201).json(r.rows[0])};
 app.post('/api/businesses/:id/images',subLimit,async(req,res)=>{const pu=await optUser(req);
  if(canMedia(pu,'media.edit'))return regImage(req,res,true);
  const b=await pool.query('select state from businesses where id=$1',[parseInt(req.params.id)||0]);
  if(b.rows[0]&&b.rows[0].state==='published')return res.status(403).json({error:'published businesses accept images via admin only'});
  return regImage(req,res,false)});
 app.post('/api/admin/businesses/:id/images',NEED('media.edit'),async(req,res)=>regImage(req,res,true));
 app.get('/api/admin/media',NEED('media.view'),async(req,res)=>{const st=['pending','approved','rejected'].includes(req.query.status)?req.query.status:null;
  const r=await pool.query(`select i.*,b.name_ar business_name,u.email uploader_email from activity_images i join businesses b on b.id=i.business_id left join users u on u.id=i.uploaded_by
   where ($1::text is null or i.status=$1) order by case i.status when 'pending' then 0 else 1 end,i.business_id,i.display_order limit 300`,[st]);res.json(r.rows)});
 app.patch('/api/admin/media/:id',NEED(null),async(req,res)=>{const id=parseInt(req.params.id)||0;
  const cur=await pool.query('select * from activity_images where id=$1',[id]);if(!cur.rows[0])return res.status(404).json({error:'not found'});
  const b=req.body||{};const sets=[],vals=[];
  if(b.status!==undefined){if(!hasP(req,'media.review'))return res.status(403).json({error:'media.review required'});
   if(!['pending','approved','rejected'].includes(b.status))return res.status(400).json({error:'bad status'});sets.push('status=$'+(vals.length+1));vals.push(b.status)}
  if(b.alt_text!==undefined){if(!hasAny(req,'media.edit','media.review'))return res.status(403).json({error:'forbidden'});sets.push('alt_text=$'+(vals.length+1));vals.push(String(b.alt_text).slice(0,200))}
  if(b.display_order!==undefined){if(!hasP(req,'media.edit'))return res.status(403).json({error:'media.edit required'});sets.push('display_order=$'+(vals.length+1));vals.push(+b.display_order||0)}
  if(!sets.length)return res.status(400).json({error:'nothing to update'});
  vals.push(id);await pool.query('update activity_images set '+sets.join(',')+' where id=$'+vals.length,vals);
  await logAct(req,'activity_images',id,'update',b);res.json({ok:true})});
 app.post('/api/admin/media/:id/primary',NEED('media.edit'),async(req,res)=>{const id=parseInt(req.params.id)||0;
  const cur=await pool.query('select business_id from activity_images where id=$1',[id]);if(!cur.rows[0])return res.status(404).json({error:'not found'});
  await pool.query('update activity_images set is_primary=(id=$1) where business_id=$2',[id,cur.rows[0].business_id]);
  await logAct(req,'activity_images',id,'primary',null);res.json({ok:true})});
 app.delete('/api/admin/media/:id',NEED('media.delete'),async(req,res)=>{const id=parseInt(req.params.id)||0;
  const cur=await pool.query('delete from activity_images where id=$1 returning public_id,business_id',[id]);if(!cur.rows[0])return res.status(404).json({error:'not found'});
  await logAct(req,'activity_images',id,'delete',{public_id:cur.rows[0].public_id});
  if(cloudOk()){const ts=Math.floor(Date.now()/1000),pid=cur.rows[0].public_id;
   await fetch(`https://api.cloudinary.com/v1_1/${CLD.cloud}/image/destroy`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({public_id:pid,timestamp:ts,api_key:CLD.key,signature:cldSign({public_id:pid,timestamp:ts})})}).catch(()=>{})}
  res.json({ok:true})});

 require('./import')(app,pool,{NEED,logAct,hasP,CLD,cldSign,MAX_IMG_MB});
 return app};
module.exports.hashPw=hashPw;
