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
 app.get('/api/businesses',async(req,res)=>{const r=await pool.query(`select id,name_ar,region_id,address,phone,data_origin,updated_at from businesses where state='published' and ($1::int is null or region_id=$1) order by id limit 100`,[req.query.region||null]);res.json(r.rows)});
 // community submission: always pending
 app.post('/api/submissions',subLimit,async(req,res)=>{const{name_ar,region_id,address,phone}=req.body||{};
  if(!name_ar||typeof name_ar!=='string'||name_ar.length>120||!Number.isInteger(region_id))return res.status(400).json({error:'invalid'});
  const ok=await pool.query(`select 1 from regions where id=$1`,[region_id]);if(!ok.rowCount)return res.status(400).json({error:'unknown region'});
  const r=await pool.query(`insert into businesses(region_id,name_ar,address,phone,state,data_origin) values($1,$2,$3,$4,'pending','community_submitted') returning id,state`,[region_id,name_ar,address||null,phone||null]);res.status(201).json(r.rows[0])});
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
 app.use((e,req,res,n)=>{console.error(e.message);res.status(500).json({error:'server error'})});
 return app};
module.exports.hashPw=hashPw;
