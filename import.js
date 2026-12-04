// Phase D: bulk activities import (Excel/CSV) - routes mounted inside make()
function parseCSV(text){const rows=[];let row=[],cur='',q=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(q){if(c==='"'){if(text[i+1]==='"'){cur+='"';i++}else q=false}else cur+=c}
  else if(c==='"')q=true;
  else if(c===','){row.push(cur);cur=''}
  else if(c==='\n'){row.push(cur);rows.push(row);row=[];cur=''}
  else if(c==='\r'){}
  else cur+=c}
 if(cur!==''||row.length){row.push(cur);rows.push(row)}
 return rows}
const XLSX=require('xlsx'),crypto=require('crypto');
const JSZip=require('jszip');
module.exports=function(app,pool,H){
 const{NEED,logAct,hasP,CLD,cldSign,MAX_IMG_MB}=H;
 const HEADERS=['activity_name','village_name','category','address','description','phone','latitude','longitude','whatsapp','website','facebook','instagram','image_url','source','verification_status'];
 const TEMPLATE_ROWS=[['نشاط تجريبي للحلويات','حي أول المحلة الكبرى','المطاعم والأطعمة','شارع الجمهورية','وصف مختصر للنشاط','0402222333','30.969','31.167','01000000000','https://example.com','https://facebook.com/page','https://instagram.com/acct','https://example.com/image.jpg','مصدر البيانات','unverified']];
 const digits=s=>String(s||'').replace(/\D/g,'');
 const okPhone=s=>{if(s==null||String(s).trim()==='')return true;let t=String(s).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));t=t.replace(/[\s\-+()]/g,'');return /^\d{7,15}$/.test(t)};
 const okCoord=(v,lo,hi)=>v==null||v===''||(!isNaN(+v)&&+v>=lo&&+v<=hi);
 const okUrl=s=>!s||/^https?:\/\/\S+\.\S+/i.test(String(s));
 const normKey=async(vals,sql)=>{const out={};if(!vals.length)return out;
  const r=await pool.query(sql,[vals]);for(const row of r.rows)(out[row.k]=out[row.k]||[]).push(row);return out};
 async function matchRows(rows){
  const vnames=[...new Set(rows.map(r=>r.village_name).filter(v=>v&&String(v).trim()))].map(String);
  const cnames=[...new Set(rows.map(r=>r.category).filter(v=>v&&String(v).trim()))].map(String);
  const regs=await normKey(vnames,`select v k,r.id,r.name_ar,r.level,r.parent_id from unnest($1::text[]) v join regions r on ar_norm(r.name_ar)=ar_norm(v) where r.level in('city','district','shiyakha','local_unit','village','izba')`);
  const cats=await normKey(cnames,`select v k,c.id,c.name_ar,c.slug from unnest($1::text[]) v join categories c on ar_norm(c.name_ar)=ar_norm(v) or c.slug=v`);
  const regIds=[...new Set(Object.values(regs).flat().map(r=>r.id))];
  const names=[...new Set(rows.map(r=>r.activity_name).filter(v=>v&&String(v).trim()))].map(String);
  const phones=[...new Set(rows.map(r=>digits(r.phone)).filter(d=>d.length>=7))];
  const dupName={},dupPhone={},dupSim={};
  if(regIds.length&&names.length){
   const ex=await pool.query(`select v k,b.id,b.name_ar,b.region_id from unnest($1::text[]) v join businesses b on b.region_id=any($2::int[]) and b.state<>'rejected' and ar_norm(b.name_ar)=ar_norm(v)`,[names,regIds]);
   for(const r of ex.rows)(dupName[r.k]=dupName[r.k]||[]).push(r);
   const sim=await pool.query(`select v k,b.id,b.name_ar,b.region_id,similarity(ar_norm(b.name_ar),ar_norm(v)) sim from unnest($1::text[]) v join businesses b on b.region_id=any($2::int[]) and b.state<>'rejected' and similarity(ar_norm(b.name_ar),ar_norm(v))>0.55 and similarity(ar_norm(b.name_ar),ar_norm(v))<0.995 order by v,similarity(ar_norm(b.name_ar),ar_norm(v)) desc`,[names,regIds]);
   for(const r of sim.rows)if(!dupSim[r.k])dupSim[r.k]=r}
  if(phones.length){const ph=await pool.query(`select id,name_ar,region_id,regexp_replace(coalesce(phone,''),'\\D','','g') pd from businesses where state<>'rejected' and regexp_replace(coalesce(phone,''),'\\D','','g')=any($1::text[])`,[phones]);
   for(const r of ph.rows)(dupPhone[r.pd]=dupPhone[r.pd]||[]).push(r)}
  return{regs,cats,dupName,dupPhone,dupSim}}
 function classify(r,ctx){
  if(!r.activity_name||!String(r.activity_name).trim())return['invalid','اسم النشاط مطلوب (activity_name)'];
  if(String(r.activity_name).length>120)return['invalid','اسم النشاط أطول من 120 حرفًا'];
  if(!r.village_name||!String(r.village_name).trim())return['invalid','اسم القرية/المدينة مطلوب (village_name)'];
  if(!r.category||!String(r.category).trim())return['invalid','القسم مطلوب (category)'];
  if(!okPhone(r.phone))return['invalid','رقم الهاتف غير صحيح - استخدم أرقامًا فقط (7-15 رقمًا)'];
  if(!okPhone(r.whatsapp))return['invalid','رقم الواتساب غير صحيح'];
  if(!okCoord(r.latitude,-90,90)||!okCoord(r.longitude,-180,180))return['invalid','إحداثيات غير صحيحة (latitude: -90..90, longitude: -180..180)'];
  if(!okUrl(r.website))return['invalid','رابط الموقع الإلكتروني غير صحيح - يجب أن يبدأ بـ http:// أو https://'];
  if(!okUrl(r.image_url))return['invalid','رابط الصورة غير صحيح'];
  if(!okUrl(r.facebook)||!okUrl(r.instagram))return['invalid','رابط فيسبوك/إنستجرام غير صحيح'];
  const regs=ctx.regs[String(r.village_name)]||[];
  if(!regs.length)return['unknown_geo',null];
  const reg=regs.find(x=>x.level==='village')||regs.find(x=>x.level==='local_unit')||regs[0];
  const cats=ctx.cats[String(r.category)]||[];
  if(!cats.length)return['unknown_cat',null,reg];
  return[null,null,reg,cats[0]]}
 async function findDup(reg_id,name,phone,pool){
  const d=digits(phone);
  if(d.length>=7){const p=await pool.query(`select id,name_ar from businesses where region_id=$1 and state<>'rejected' and regexp_replace(coalesce(phone,''),'\\D','','g')=$2 limit 1`,[reg_id,d]);if(p.rows[0])return{kind:'dup_exact',biz:p.rows[0],why:'نفس رقم الهاتف في نفس القرية'}}
  const n=await pool.query(`select id,name_ar,similarity(ar_norm(name_ar),ar_norm($2)) sim from businesses where region_id=$1 and state<>'rejected' and (ar_norm(name_ar)=ar_norm($2) or similarity(ar_norm(name_ar),ar_norm($2))>0.55) order by ar_norm(name_ar)=ar_norm($2) desc, sim desc limit 1`,[reg_id,name]);
  if(n.rows[0])return n.rows[0].sim>=0.99||n.rows[0].name_ar?{kind:+n.rows[0].sim>=0.99?'dup_exact':'dup_possible',biz:n.rows[0],why:'تشابه الاسم ('+Math.round(+n.rows[0].sim*100)+'%) مع "'+n.rows[0].name_ar+'"'}:null;
  return null}
 // --- template download
 app.get('/api/admin/import/template.xlsx',NEED('activities.import'),async(req,res)=>{
  const instr=[['دليل المحلة الكبرى - نموذج استيراد الأنشطة بالجملة'],[''],['التعليمات:'],['1. املأ ورقة "البيانات" بصف لكل نشاط. الأعمدة الإلزامية: activity_name, village_name, category.'],['2. village_name يجب أن يطابق اسم قرية أو مدينة أو حي موجود في الدليل (بالعربية كما هو مسجل).'],['3. category يجب أن يطابق اسم قسم موجود في الدليل.'],['4. كل الأنشطة المستوردة تدخل "بانتظار المراجعة" ولا تُنشر إلا باعتماد إداري.'],['5. الأعمدة الاختيارية اتركها فارغة إن لم تتوفر. لا تغيّر أسماء الأعمدة في الصف الأول.'],['6. verification_status: اتركه فارغًا أو unverified ما لم يكن لديك مصدر رسمي؛ القيم المسموحة: confirmed_official, reported_secondary, unverified.'],['7. image_url: رابط صورة مباشر (اختياري)؛ تُخزَّن الصورة في التخزين الدائم للدليل.'],['8. صور الأنشطة بملف ZIP: بعد رفع الملف وظهور المعاينة يمكنك رفع ملف ZIP يحتوي الصور؛ سمِّ كل صورة برقم صفها في ورقة "البيانات" (مثل 2.png للصف الثاني) أو باسم النشاط بالضبط كما في عمود activity_name. الصيغ المسموحة: jpg وpng وwebp وheic؛ حتى 5MB للصورة و25MB للملف كله و100 صورة كحد أقصى. الصور غير المطابقة تُعرض بالاسم ولا تُستورد.']];
  const wb=XLSX.utils.book_new();
  const ws1=XLSX.utils.aoa_to_sheet(instr);ws1['!cols']=[{wch:110}];
  const ws2=XLSX.utils.aoa_to_sheet([HEADERS,...TEMPLATE_ROWS]);ws2['!cols']=HEADERS.map(()=>({wch:22}));
  XLSX.utils.book_append_sheet(wb,ws2,'البيانات');XLSX.utils.book_append_sheet(wb,ws1,'تعليمات');
  const buf=XLSX.write(wb,{type:'buffer',bookType:'xlsx'});
  await logAct(req,'import',null,'template',null);
  res.set({'content-type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','content-disposition':'attachment; filename="mahalla-import-template.xlsx"'}).send(buf)});
 // --- preview
 app.post('/api/admin/import/preview',NEED('activities.import.preview'),async(req,res)=>{
  const{filename,content_base64}=req.body||{};
  if(!content_base64)return res.status(400).json({error:'empty'});
  const rawBuf=Buffer.from(String(content_base64),'base64');
  const isCsv=/\.csv$/i.test(String(filename||''))||!(rawBuf[0]===0x50&&rawBuf[1]===0x4B);
  let wb;try{wb=isCsv?XLSX.read(rawBuf.toString('utf8').replace(/^\uFEFF/,''),{type:'string'}):XLSX.read(rawBuf,{type:'buffer'})}catch(e){return res.status(400).json({error:'تعذر قراءة الملف - تأكد أنه XLSX أو CSV سليم'})}
  let aoa;
  if(isCsv){aoa=parseCSV(rawBuf.toString('utf8').replace(/^\uFEFF/,''))}
  else{const ws=wb.Sheets[wb.SheetNames[0]];if(!ws)return res.status(400).json({error:'الملف لا يحتوي أوراقًا'});
   aoa=XLSX.utils.sheet_to_json(ws,{header:1,defval:''})}
  const hdr=(aoa[0]||[]).map(h=>String(h).trim());
  const col=k=>hdr.indexOf(k);
  if(col('activity_name')<0||col('village_name')<0||col('category')<0)return res.status(400).json({error:'أعمدة إلزامية مفقودة: activity_name, village_name, category'});
  const rows=[];
  for(let i=1;i<aoa.length;i++){const a=aoa[i];const r={};for(const k of HEADERS){const c=col(k);r[k]=c<0?'':String(a[c]==null?'':a[c]).trim()}
   if(!HEADERS.some(k=>r[k]))continue;rows.push({row_num:i+1,...r})}
  if(!rows.length)return res.status(400).json({error:'لا توجد صفوف بيانات'});
  if(rows.length>5000)return res.status(400).json({error:'الحد الأقصى 5000 صف في الملف الواحد'});
  const ctx=await matchRows(rows);
  const b=await pool.query(`insert into import_batches(user_id,filename,status,total) values($1,$2,'preview',$3) returning id`,[req.user.id,String(filename||'ملف').slice(0,200),rows.length]);
  const bid=b.rows[0].id;let nInv=0,nGeo=0,nCat=0,nDup=0,nPos=0;const prepared=[];
  for(const r of rows){
   const[st,err,reg,cat]=classify(r,ctx);let status=st||'pending',error=err,mBiz=null;
   if(status==='unknown_geo')nGeo++;else if(status==='unknown_cat')nCat++;else if(status==='invalid')nInv++;
   if(!st&&reg){
    const pd=digits(r.phone);let dup=null;
    if(pd.length>=7&&(ctx.dupPhone[pd]||[]).some(b=>b.region_id===reg.id)){const b=ctx.dupPhone[pd].find(b=>b.region_id===reg.id);dup={kind:'dup_exact',biz:b,why:'نفس رقم الهاتف في نفس القرية ("'+b.name_ar+'")'}}
    else if((ctx.dupName[r.activity_name]||[]).some(b=>b.region_id===reg.id)){const b=ctx.dupName[r.activity_name].find(b=>b.region_id===reg.id);dup={kind:'dup_exact',biz:b,why:'نفس الاسم في نفس القرية ("'+b.name_ar+'")'}}
    else if(ctx.dupSim[r.activity_name]&&ctx.dupSim[r.activity_name].region_id===reg.id){const b=ctx.dupSim[r.activity_name];dup={kind:'dup_possible',biz:b,why:'تشابه الاسم ('+Math.round(+b.sim*100)+'%) مع "'+b.name_ar+'"'}}
    if(dup){status=dup.kind;mBiz=dup.biz.id;error=dup.why;if(dup.kind==='dup_exact')nDup++;else nPos++}}
   prepared.push([r.row_num,JSON.stringify(r),status,error,reg?reg.id:null,cat?cat.id:null,mBiz,status==='pending'?'new':status.startsWith('dup')?'skip':null])}
  for(let i=0;i<prepared.length;i+=200){
   const ch=prepared.slice(i,i+200);
   await pool.query(`insert into import_rows(batch_id,row_num,raw,status,error,region_id,category_id,match_business_id,decision)
    select $1,u.row_num,u.raw::jsonb,u.status,u.error,u.region_id,u.category_id,u.match_business_id,u.decision
    from unnest($2::int[],$3::text[],$4::text[],$5::text[],$6::int[],$7::int[],$8::int[],$9::text[])
      as u(row_num,raw,status,error,region_id,category_id,match_business_id,decision)`,
    [bid,ch.map(x=>x[0]),ch.map(x=>x[1]),ch.map(x=>x[2]),ch.map(x=>x[3]),ch.map(x=>x[4]),ch.map(x=>x[5]),ch.map(x=>x[6]),ch.map(x=>x[7])])}
  await pool.query('update import_batches set rejected=$2 where id=$1',[bid,nInv]);
  await logAct(req,'import',bid,'preview',{filename,rows:rows.length});
  res.json({batch_id:bid,total:rows.length,invalid:nInv,unknown_geo:nGeo,unknown_cat:nCat,dup_exact:nDup,dup_possible:nPos,ready:rows.length-nInv-nGeo-nCat-nDup-nPos})});
 // --- history list
 app.get('/api/admin/import',NEED('activities.import.history'),async(req,res)=>{
  const r=await pool.query(`select b.id,b.filename,b.status,b.total,b.imported,b.updated,b.skipped,b.rejected,b.created_at,b.finished_at,u.email user_email from import_batches b left join users u on u.id=b.user_id order by b.id desc limit 100`);res.json(r.rows)});
 // --- batch details
 app.get('/api/admin/import/:id',NEED(null),async(req,res)=>{
  if(!hasAny(req,'activities.import','activities.import.history','activities.import.preview'))return res.status(403).json({error:'forbidden'});
  const id=parseInt(req.params.id)||0;
  const b=await pool.query('select * from import_batches where id=$1',[id]);if(!b.rows[0])return res.status(404).json({error:'not found'});
  const rows=await pool.query('select id,row_num,raw,status,error,region_id,category_id,match_business_id,business_id,decision,image_note from import_rows where batch_id=$1 order by row_num limit 5000',[id]);
  res.json({batch:b.rows[0],rows:rows.rows})});
 // --- errors csv
 app.get('/api/admin/import/:id/errors.csv',NEED('activities.import.history'),async(req,res)=>{
  const id=parseInt(req.params.id)||0;
  const rows=await pool.query(`select row_num,raw,status,error from import_rows where batch_id=$1 and status in('invalid','unknown_geo','unknown_cat','failed') order by row_num`,[id]);
  const esc=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
  const csv=['row,activity_name,village_name,category,status,error',...rows.rows.map(r=>[r.row_num,r.raw.activity_name,r.raw.village_name,r.raw.category,r.status,r.error].map(esc).join(','))].join('\n');
  res.set({'content-type':'text/csv; charset=utf-8','content-disposition':'attachment; filename="import-'+id+'-errors.csv"'}).send('﻿'+csv)});
 // --- execute
 function sniffImg(buf){
  if(buf.length>3&&buf[0]===0xFF&&buf[1]===0xD8)return 'jpg';
  if(buf.length>8&&buf[0]===0x89&&buf[1]===0x50&&buf[2]===0x4E&&buf[3]===0x47)return 'png';
  if(buf.length>12&&buf.slice(0,4).toString('ascii')==='RIFF'&&buf.slice(8,12).toString('ascii')==='WEBP')return 'webp';
  if(buf.length>12&&buf.slice(4,8).toString('ascii')==='ftyp'){const br=buf.slice(8,12).toString('ascii');if(br.startsWith('heic')||br.startsWith('heix')||br.startsWith('hevc')||br.startsWith('mif1'))return 'heic'}
  return null}
 app.post('/api/admin/import/:id/images',NEED('activities.import'),async(req,res)=>{
  const id=parseInt(req.params.id)||0;
  const b=await pool.query('select * from import_batches where id=$1',[id]);
  if(!b.rows[0])return res.status(404).json({error:'not found'});
  if(b.rows[0].status!=='preview')return res.status(409).json({error:'يمكن رفع الصور فقط لدفعة في مرحلة المعاينة'});
  const{content_base64}=req.body||{};
  if(!content_base64)return res.status(400).json({error:'empty'});
  if(!CLD.cloud)return res.status(503).json({error:'التخزين الدائم غير مهيأ'});
  let zip;try{zip=await JSZip.loadAsync(Buffer.from(String(content_base64),'base64'))}catch(e){return res.status(400).json({error:'تعذر قراءة ملف ZIP'})}
  const rows=(await pool.query('select id,row_num,raw from import_rows where batch_id=$1',[id])).rows;
  const byNum={};
  for(const r of rows)byNum[r.row_num]=r;
  const entries=Object.values(zip.files).filter(f=>!f.dir&&!f.name.split('/').pop().startsWith('.'));
  if(!entries.length)return res.status(400).json({error:'ملف ZIP فارغ'});
  if(entries.length>100)return res.status(400).json({error:'الحد الأقصى 100 صورة في الملف الواحد'});
  // match non-numeric filenames to row activity names with the SQL normalizer (Arabic-aware)
  const nameKeys=entries.map(f=>f.name.split('/').pop().replace(/\.[^.]+$/,'')).filter(b2=>!/^\d+$/.test(b2));
  const byName={};
  if(nameKeys.length){const nm=await pool.query(`select v k,r.id from unnest($1::text[]) v join import_rows r on r.batch_id=$2 and ar_norm(coalesce(r.raw->>'activity_name',''))=ar_norm(v)`,[nameKeys,id]);
   for(const m of nm.rows)if(!byName[m.k])byName[m.k]=rows.find(r=>r.id===m.id)}
  let matched=0;const unmatched=[],bad_type=[],too_big=[],failed=[];
  let totalBytes=0;
  for(const f of entries){
   const base=f.name.split('/').pop().replace(/\.[^.]+$/,'');
   const buf=await f.async('nodebuffer');
   totalBytes+=buf.length;
   if(totalBytes>25*1048576){too_big.push(f.name+' (الحجم الكلي تجاوز 25MB)');break}
   const fmt=sniffImg(buf);
   if(!fmt){bad_type.push(f.name);continue}
   if(buf.length>MAX_IMG_MB*1048576){too_big.push(f.name);continue}
   let row=null;
   if(/^\d+$/.test(base))row=byNum[+base]||null;
   if(!row)row=byName[base]||null;
   if(!row){unmatched.push(f.name);continue}
   try{
    const ts=Math.floor(Date.now()/1000),folder='mahalla/import_batch_'+id,pub='r'+row.id;
    const fd=new FormData();fd.append('file',new Blob([buf],{type:'image/'+(fmt==='jpg'?'jpeg':fmt)}));fd.append('api_key',CLD.key);fd.append('timestamp',ts);fd.append('folder',folder);fd.append('public_id',pub);fd.append('overwrite','true');fd.append('signature',cldSign({folder,public_id:pub,overwrite:'true',timestamp:ts}));
    const up=await fetch('https://api.cloudinary.com/v1_1/'+CLD.cloud+'/image/upload',{method:'POST',body:fd,signal:AbortSignal.timeout(30000)});
    const uj=await up.json();
    if(up.ok&&uj.public_id&&['jpg','jpeg','png','webp','heic','heif'].includes(String(uj.format||'').toLowerCase())){
     await pool.query("update import_rows set image_public_id=$3,image_url=$4,image_format=$5,image_bytes=$6,image_note='image attached from zip' where id=$1 and batch_id=$2",[row.id,id,uj.public_id,uj.secure_url,String(uj.format).toLowerCase(),uj.bytes||buf.length]);
     matched++}
    else failed.push(f.name)}catch(ue){failed.push(f.name)}}
  await logAct(req,'import',id,'images_zip',{matched,unmatched:unmatched.length,bad_type:bad_type.length,too_big:too_big.length,failed:failed.length});
  res.json({ok:true,matched,unmatched,bad_type,too_big,failed})});
 app.post('/api/admin/import/:id/execute',NEED('activities.import.execute'),async(req,res)=>{
  const id=parseInt(req.params.id)||0;
  const b=await pool.query('select * from import_batches where id=$1',[id]);
  if(!b.rows[0])return res.status(404).json({error:'not found'});
  if(['running','done','rolled_back'].includes(b.rows[0].status))return res.status(409).json({error:'batch already '+b.rows[0].status});
  const decisions=Array.isArray((req.body||{}).rows)?req.body.rows:[];
  for(const d of decisions){const rid=+d.row_id;if(!rid)continue;
   if(d.decision==='exclude')await pool.query("update import_rows set status='excluded' where batch_id=$1 and id=$2 and status<>'imported' and status<>'updated'",[id,rid]);
   else await pool.query(`update import_rows set decision=$3, region_id=coalesce($4,region_id), category_id=coalesce($5,category_id),
     status=case when status in('unknown_geo','unknown_cat') and coalesce($4,region_id) is not null and coalesce($5,category_id) is not null then 'pending' else status end
     where batch_id=$1 and id=$2 and status<>'imported' and status<>'updated' and status<>'excluded'`,[id,rid,['new','skip','update'].includes(d.decision)?d.decision:null,Number.isInteger(d.region_id)?d.region_id:null,Number.isInteger(d.category_id)?d.category_id:null]);
   if(d.edits&&typeof d.edits==='object'){const cur=await pool.query('select raw from import_rows where batch_id=$1 and id=$2',[id,rid]);
    if(cur.rows[0]){const raw={...cur.rows[0].raw};for(const k of HEADERS)if(d.edits[k]!=null)raw[k]=String(d.edits[k]).slice(0,1000);
     await pool.query('update import_rows set raw=$3 where batch_id=$1 and id=$2',[id,rid,JSON.stringify(raw)])}}}
  await pool.query("update import_batches set status='running' where id=$1",[id]);
  const canUpdate=hasP(req,'activities.import.update_existing');
  let imported=0,updated=0,skipped=0,rejected=0;
  const rows=(await pool.query(`select * from import_rows where batch_id=$1 and status in('pending','dup_exact','dup_possible','failed') order by row_num`,[id])).rows;
  for(let i=0;i<rows.length;i+=50){
   const chunk=rows.slice(i,i+50);const client=await pool.connect();
   try{await client.query('begin');
    // fast path: batch-insert rows whose decision is "new"
    const news=chunk.filter(r=>{const dec=r.decision||(r.status==='pending'?'new':'skip');return dec==='new'&&r.region_id&&r.category_id});
    if(news.length){
     const rawOf=r=>r.raw;
     const note=r=>('استيراد جماعي: '+String(b.rows[0].filename||'')+' (دفعة #'+id+', صف '+r.id+')'+(r.raw.source?' | المصدر: '+String(r.raw.source).slice(0,100):'')).slice(0,300);
     const ver=r=>req.user.role==='super_admin'&&['confirmed_official','موثق'].includes(String(r.raw.verification_status||''));
     const ins=await client.query(`insert into businesses(region_id,category_id,name_ar,description,address,phone,whatsapp,website,facebook,instagram,lat,lon,state,data_origin,source_note,verified)
      select region_id,category_id,name_ar,description,address,phone,whatsapp,website,facebook,instagram,lat,lon,'pending','import',note,ver
      from unnest($1::int[],$2::int[],$3::text[],$4::text[],$5::text[],$6::text[],$7::text[],$8::text[],$9::text[],$10::text[],$11::numeric[],$12::numeric[],$13::text[],$14::bool[])
        as u(region_id,category_id,name_ar,description,address,phone,whatsapp,website,facebook,instagram,lat,lon,note,ver) returning id`,
      [news.map(r=>r.region_id),news.map(r=>r.category_id),news.map(r=>String(rawOf(r).activity_name).slice(0,120)),news.map(r=>String(rawOf(r).description||'').slice(0,1000)||null),news.map(r=>String(rawOf(r).address||'').slice(0,300)||null),news.map(r=>String(rawOf(r).phone||'').slice(0,30)||null),news.map(r=>String(rawOf(r).whatsapp||'').slice(0,30)||null),news.map(r=>String(rawOf(r).website||'').slice(0,200)||null),news.map(r=>String(rawOf(r).facebook||'').slice(0,200)||null),news.map(r=>String(rawOf(r).instagram||'').slice(0,200)||null),news.map(r=>rawOf(r).latitude?+rawOf(r).latitude:null),news.map(r=>rawOf(r).longitude?+rawOf(r).longitude:null),news.map(note),news.map(ver)]);
     const ids=ins.rows.map(x=>x.id);
     const map=await client.query(`select id,(regexp_match(source_note,'صف (\\d+)'))[1]::bigint rid from businesses where id=any($1::int[])`,[ids]);
     const byRid={};for(const m of map.rows)byRid[m.rid]=m.id;
     await client.query(`update import_rows ir set status='imported',business_id=m.bid from (select * from unnest($1::bigint[],$2::int[])) as m(rid,bid) where ir.id=m.rid`,
      [news.map(r=>r.id),news.map(r=>byRid[r.id]||null)]);
     for(const r of news){r.business_id=byRid[r.id];imported++}
     const zipImg=news.filter(r=>r.business_id&&r.image_public_id);
     if(zipImg.length){
      await client.query(`insert into activity_images(business_id,public_id,url,format,bytes,alt_text,is_primary,display_order,uploaded_by,uploader_label,status)
       select u.business_id,u.public_id,u.url,u.format,u.bytes,u.alt,true,0,$1,'import','pending'
       from unnest($2::int[],$3::text[],$4::text[],$5::text[],$6::int[],$7::text[]) as u(business_id,public_id,url,format,bytes,alt)`,
       [req.user.id,zipImg.map(r=>r.business_id),zipImg.map(r=>r.image_public_id),zipImg.map(r=>r.image_url),zipImg.map(r=>r.image_format||'jpg'),zipImg.map(r=>r.image_bytes||null),zipImg.map(r=>String(r.raw.activity_name).slice(0,200))]);
      await client.query(`update import_rows ir set image_note='image imported' from (select * from unnest($1::bigint[])) as u(rid) where ir.id=u.rid`,[zipImg.map(r=>r.id)])}
     for(const r of news){const raw=r.raw;if(r.image_public_id)continue;if(!raw.image_url||!r.business_id||!CLD.cloud)continue;
      try{const img=await fetch(raw.image_url,{signal:AbortSignal.timeout(12000)});
       if(!img.ok){await client.query("update import_rows set image_note='image url fetch failed' where id=$1",[r.id]);continue}
       const ct=img.headers.get('content-type')||'';const buf=Buffer.from(await img.arrayBuffer());
       if(!ct.startsWith('image/')||!buf.length||buf.length>MAX_IMG_MB*1048576){await client.query("update import_rows set image_note='image url not an image or too large' where id=$1",[r.id]);continue}
       const ts=Math.floor(Date.now()/1000),folder='mahalla/biz_'+r.business_id;
       const fd=new FormData();fd.append('file',new Blob([buf],{type:ct}));fd.append('api_key',CLD.key);fd.append('timestamp',ts);fd.append('folder',folder);fd.append('signature',cldSign({folder,timestamp:ts}));
       const up=await fetch('https://api.cloudinary.com/v1_1/'+CLD.cloud+'/image/upload',{method:'POST',body:fd,signal:AbortSignal.timeout(30000)});
       const uj=await up.json();
       if(up.ok&&uj.public_id&&['jpg','jpeg','png','webp','heic','heif'].includes(String(uj.format||'').toLowerCase())){
        await client.query(`insert into activity_images(business_id,public_id,url,format,bytes,width,height,alt_text,is_primary,display_order,uploaded_by,uploader_label,status) values($1,$2,$3,$4,$5,$6,$7,$8,true,0,$9,'import','pending')`,
         [r.business_id,uj.public_id,uj.secure_url,String(uj.format).toLowerCase(),uj.bytes||null,uj.width||null,uj.height||null,String(raw.activity_name).slice(0,200),req.user.id]);
        await client.query("update import_rows set image_note='image imported' where id=$1",[r.id])}
       else await client.query("update import_rows set image_note='cloudinary upload failed' where id=$1",[r.id])}
      catch(ie){await client.query("update import_rows set image_note='image fetch error' where id=$1",[r.id]).catch(()=>{})}}}
    for(const r of chunk){
     if(news.includes(r))continue;
     try{
      const raw=r.raw;const dec=r.decision||(r.status==='pending'?'new':'skip');
      if(dec==='skip'||!r.region_id||!r.category_id){await client.query("update import_rows set status='skipped' where id=$1",[r.id]);skipped++;continue}
      if(dec==='update'&&r.match_business_id&&canUpdate){
       const prev=await client.query('select * from businesses where id=$1',[r.match_business_id]);
       if(!prev.rows[0]){await client.query("update import_rows set status='failed',error='النشاط المطابق لم يعد موجودًا' where id=$1",[r.id]);rejected++;continue}
       await client.query(`update businesses set address=coalesce($2,address),phone=coalesce($3,phone),whatsapp=coalesce($4,whatsapp),website=coalesce($5,website),facebook=coalesce($6,facebook),instagram=coalesce($7,instagram),description=coalesce($8,description),lat=coalesce($9,lat),lon=coalesce($10,lon),updated_at=now() where id=$1`,
        [r.match_business_id,raw.address||null,raw.phone||null,raw.whatsapp||null,raw.website||null,raw.facebook||null,raw.instagram||null,raw.description||null,raw.latitude?+raw.latitude:null,raw.longitude?+raw.longitude:null]);
       await client.query("update import_rows set status='updated',business_id=$2,prev=$3 where id=$1",[r.id,r.match_business_id,JSON.stringify(prev.rows[0])]);updated++;continue}
      if(dec==='update'&&!canUpdate){await client.query("update import_rows set status='failed',error='لا صلاحية تحديث الأنشطة الموجودة (activities.import.update_existing)' where id=$1",[r.id]);rejected++;continue}
      const ins=await client.query(`insert into businesses(region_id,category_id,name_ar,description,address,phone,whatsapp,website,facebook,instagram,lat,lon,state,data_origin,source_note,verified)
        values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pending','import',$13,$14) returning id`,
        [r.region_id,r.category_id,String(raw.activity_name).slice(0,120),String(raw.description||'').slice(0,1000)||null,String(raw.address||'').slice(0,300)||null,String(raw.phone||'').slice(0,30)||null,String(raw.whatsapp||'').slice(0,30)||null,String(raw.website||'').slice(0,200)||null,String(raw.facebook||'').slice(0,200)||null,String(raw.instagram||'').slice(0,200)||null,raw.latitude?+raw.latitude:null,raw.longitude?+raw.longitude:null,
         ('استيراد جماعي: '+String(b.rows[0].filename||'')+' (دفعة #'+id+', صف '+r.id+')'+(raw.source?' | المصدر: '+String(raw.source).slice(0,100):'')).slice(0,300),
         req.user.role==='super_admin'&&['confirmed_official','موثق'].includes(String(raw.verification_status||''))]);
      await client.query("update import_rows set status='imported',business_id=$2 where id=$1",[r.id,ins.rows[0].id]);imported++;
      if(raw.image_url&&CLD.cloud){
       try{const img=await fetch(raw.image_url,{signal:AbortSignal.timeout(12000)});
        if(img.ok){const ct=img.headers.get('content-type')||'';const buf=Buffer.from(await img.arrayBuffer());
         if(ct.startsWith('image/')&&buf.length>0&&buf.length<=MAX_IMG_MB*1048576){
          const ts=Math.floor(Date.now()/1000),folder='mahalla/biz_'+ins.rows[0].id;
          const sig=cldSign({folder,timestamp:ts});
          const fd=new FormData();fd.append('file',new Blob([buf],{type:ct}));fd.append('api_key',CLD.key);fd.append('timestamp',ts);fd.append('folder',folder);fd.append('signature',sig);
          const up=await fetch('https://api.cloudinary.com/v1_1/'+CLD.cloud+'/image/upload',{method:'POST',body:fd,signal:AbortSignal.timeout(30000)});
          const uj=await up.json();
          if(up.ok&&uj.public_id){const fmt=String(uj.format||'').toLowerCase();
           if(['jpg','jpeg','png','webp','heic','heif'].includes(fmt)){
            await client.query(`insert into activity_images(business_id,public_id,url,format,bytes,width,height,alt_text,is_primary,display_order,uploaded_by,uploader_label,status) values($1,$2,$3,$4,$5,$6,$7,$8,true,0,$9,'import','pending')`,
             [ins.rows[0].id,uj.public_id,uj.secure_url,fmt,uj.bytes||null,uj.width||null,uj.height||null,String(raw.activity_name).slice(0,200),req.user.id]);
            await client.query("update import_rows set image_note='image imported' where id=$1",[r.id])}
           else await client.query("update import_rows set image_note='unsupported image format' where id=$1",[r.id])}
          else await client.query("update import_rows set image_note='cloudinary upload failed' where id=$1",[r.id])}
         else await client.query("update import_rows set image_note='image url not an image or too large' where id=$1",[r.id])}
        else await client.query("update import_rows set image_note='image url fetch failed' where id=$1",[r.id])}
       catch(ie){await client.query("update import_rows set image_note='image fetch error' where id=$1",[r.id]).catch(()=>{})}}}
     catch(re){await client.query("update import_rows set status='failed',error=$2 where id=$1",[r.id,String(re.message||re).slice(0,300)]);rejected++}}
    await client.query('commit');
    await pool.query('update import_batches set imported=$2,updated=$3,skipped=$4,rejected=$5 where id=$1',[id,imported,updated,skipped,rejected])}
   catch(ce){await client.query('rollback');await pool.query("update import_batches set status='failed',error=$2 where id=$1",[id,String(ce.message||ce).slice(0,300)]);client.release();return res.status(500).json({error:'chunk failed',imported,updated,skipped,rejected})}
   client.release()}
  await pool.query("update import_batches set status='done',finished_at=now(),imported=$2,updated=$3,skipped=$4,rejected=$5 where id=$1",[id,imported,updated,skipped,rejected]);
  await logAct(req,'import',id,'execute',{imported,updated,skipped,rejected});
  res.json({ok:true,imported,updated,skipped,rejected})});
 // --- rollback
 app.post('/api/admin/import/:id/rollback',NEED('activities.import.rollback'),async(req,res)=>{
  const id=parseInt(req.params.id)||0;
  const b=await pool.query('select * from import_batches where id=$1',[id]);
  if(!b.rows[0])return res.status(404).json({error:'not found'});
  if(b.rows[0].status!=='done')return res.status(409).json({error:'only a finished batch can be rolled back'});
  const rows=(await pool.query("select * from import_rows where batch_id=$1 and status in('imported','updated')",[id])).rows;
  let del=0,rest=0,keep=0;
  // fast path: batch-delete imported rows whose business is still pending with no images
  const d=await pool.query(`delete from businesses b where b.state='pending' and b.id in(select business_id from import_rows where batch_id=$1 and status='imported' and business_id is not null) and not exists(select 1 from activity_images ai where ai.business_id=b.id) returning b.id`,[id]);
  const delIds=d.rows.map(x=>x.id);del=delIds.length;
  if(delIds.length)await pool.query(`update import_rows set status='skipped',business_id=null where batch_id=$1 and status='imported' and business_id=any($2::int[])`,[id,delIds]);
  keep=(await pool.query("select count(*) c from import_rows where batch_id=$1 and status='imported' and business_id is not null",[id])).rows[0].c|0;
  for(const r of rows){
   if(r.status==='updated'&&r.prev&&r.business_id){
    const p=r.prev;
    await pool.query(`update businesses set region_id=$2,category_id=$3,name_ar=$4,address=$5,phone=$6,whatsapp=$7,website=$8,facebook=$9,instagram=$10,description=$11,lat=$12,lon=$13,updated_at=now() where id=$1`,
     [r.business_id,p.region_id,p.category_id,p.name_ar,p.address,p.phone,p.whatsapp,p.website,p.facebook,p.instagram,p.description,p.lat,p.lon]);
    await pool.query("update import_rows set status='dup_possible' where id=$1",[r.id]);rest++}}
  await pool.query("update import_batches set status='rolled_back' where id=$1",[id]);
  await logAct(req,'import',id,'rollback',{deleted:del,restored:rest,kept:keep});
  res.json({ok:true,deleted:del,restored:rest,kept:keep})});
};
function hasAny(req,...ks){return req.perms.has('*')||ks.some(k=>req.perms.has(k))}
