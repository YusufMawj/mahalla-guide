const cldT=(u,t)=>u.replace('/upload/','/upload/'+t+'/');
const $=s=>document.querySelector(s),app=$('#app');
const ST={confirmed_official:'موثق من مصدر رسمي',reported_secondary:'وارد من مصدر ثانوي (قيد التحقق)',unverified:'غير موثق'};
const LV={local_unit:'وحدة محلية',village:'قرية',city:'مدينة',markaz:'مركز',district:'حي',shiyakha:'شياخة',izba:'عزبة'};
const VST={confirmed_official:'موثق',reported_secondary:'مصدر ثانوي',unverified:'غير موثق',under_review:'قيد التحقق',rejected:'مرفوض',needs_correction:'يحتاج تصحيح'};
const CATS=['التسوق والتجارة','المطاعم والأطعمة','الصحة والطب','الخدمات المهنية','الحرف والصيانة','التعليم','الخدمات العامة','العقارات والسيارات','المجتمع والحياة المحلية'];
const arNormJs=s=>String(s??'').toLowerCase().replace(/[ً-ْـ\s]+/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=p=>fetch('/api'+p).then(r=>r.json());
const badge=s=>`<span class="badge b-${esc(s)}">${esc(ST[s]||s)}</span>`;
if(localStorage.getItem('theme')==='dark')document.documentElement.dataset.theme='dark';
$('#theme').onclick=()=>{const d=document.documentElement;d.dataset.theme=d.dataset.theme==='dark'?'':'dark';localStorage.setItem('theme',d.dataset.theme||'light')};
function setSEO(t,d){document.title=t+' | دليل المحلة الكبرى';if(d)document.querySelector('meta[name=description]').content=d}
function bizCard(b){return `<div class="card"><h3><a href="#/b/${b.id}">${esc(b.name_ar)}</a>${b.verified?' <span class="badge b-confirmed_official">نشاط موثق</span>':''}</h3><p class="note">${esc(b.address||'')}</p>${b.phone?`<a class="btn" href="tel:${esc(b.phone)}">اتصال</a>`:''}</div>`}
async function home(){setSEO('الرئيسية');
 const units=await api('/regions?level=local_unit'),cats=await api('/categories');
 app.innerHTML=`<section class="hero"><h1>دليل المحلة الكبرى</h1><p>مدينة ومركز المحلة الكبرى – محافظة الغربية</p>
 <form class="search" id="sf" style="max-width:none"><input id="q" list="sugg" autocomplete="off" placeholder="ابحث: صيدلية، سباك، اسم قرية..." aria-label="بحث"><select id="vsel"><option value="">كل القرى والمناطق</option>${units.map(u=>`<option value="${u.id}">${esc(u.name_ar)}</option>`).join('')}</select><button class="p" type="submit">بحث</button></form></section>
 <h2>الأقسام الرئيسية</h2><div class="cats">${cats.map(c=>`<a class="card" href="#/cat/${c.id}">${esc(c.name_ar)}</a>`).join('')}</div>
 <h2>الوحدات المحلية بمركز المحلة الكبرى</h2><div class="grid">${units.map(u=>`<a class="card" href="#/r/${u.id}"><h3>${esc(u.name_ar)}</h3>${badge(u.status)}</a>`).join('')}</div>
 <h2>أحدث الإضافات</h2><div id="latest" class="empty">جارٍ التحميل…</div>
 <h2>الخريطة التفاعلية</h2><p><a class="btn" href="#/map">افتح الخريطة</a></p>
 <p style="text-align:center"><a class="btn" href="#/add">أضف نشاطك التجاري</a></p>`;

 $('#sf').onsubmit=e=>{e.preventDefault();const v=$('#vsel').value,q=$('#q').value.trim();location.hash=q?'#/search/'+encodeURIComponent(q):v?'#/r/'+v:'#/'};
 const bs=await api('/businesses');$('#latest').className=bs.length?'grid':'empty';$('#latest').innerHTML=bs.length?bs.slice(-6).map(bizCard).join(''):'لا توجد أنشطة منشورة بعد. كن أول من يضيف نشاطه، وسيُنشر بعد مراجعة الإدارة.'}
async function villages(){setSEO('القرى');const vs=await api('/regions?level=village'),us=await api('/regions?level=local_unit'),ds=await api('/regions?level=district'),sh=await api('/regions?level=shiyakha');
 const sec=(t,arr)=>arr.length?`<h2>${t}</h2><div class="grid">${arr.map(v=>`<a class="card" href="#/r/${v.id}"><h3>${esc(v.name_ar)}</h3>${badge(v.status)}</a>`).join('')}</div>`:'';
 app.innerHTML=`<h2>مناطق دليل المحلة الكبرى</h2><p class="note">كل منطقة معها حالة التحقق من تبعيتها الإدارية.</p>${sec('مدينة المحلة الكبرى - الأحياء',ds)}${sec('مدينة المحلة الكبرى - الشياخات',sh)}${sec('الوحدات المحلية بالمركز',us)}${sec('قرى مركز المحلة الكبرى ('+vs.length+')',vs)}`}
async function region(id){const r=await api('/regions/'+id);if(r.error){app.innerHTML='<div class="empty">غير موجود</div>';return}
 setSEO(r.name_ar,`صفحة ${r.name_ar} في دليل المحلة الكبرى`);
 const kids=await api('/regions?parent='+id),bs=await api('/businesses?region='+id);
 app.innerHTML=`<h1>${esc(r.name_ar)}</h1><p>${esc(LV[r.level]||r.level)} ${badge(r.status)}</p>
 ${kids.length?`<h2>التوابع</h2><div class="grid">${kids.map(k=>`<a class="card" href="#/r/${k.id}"><h3>${esc(k.name_ar)}</h3>${badge(k.status)}</a>`).join('')}</div>`:''}
 <h2>الأنشطة والخدمات</h2>${bs.length?`<div class="grid">${bs.map(bizCard).join('')}</div>`:'<div class="empty">لا توجد أنشطة منشورة هنا بعد.</div>'}
 <h2>المصادر</h2><ul class="src">${(r.sources||[]).map(s=>`<li><a href="${esc(s.url)}" rel="noopener" target="_blank">${esc(s.title)}</a> – تاريخ التحقق ${esc(s.checked_at)}</li>`).join('')||'<li>لا مصدر مسجل</li>'}</ul>
 <p><a class="btn" href="#/add?region=${id}">أضف نشاطاً في ${esc(r.name_ar)}</a></p>`}
async function search(q){setSEO('بحث: '+q);const r=await api('/search?q='+encodeURIComponent(q));
 app.innerHTML=`<h2>نتائج البحث عن «${esc(q)}»</h2>${r.message?`<div class="empty">${esc(r.message)}. جرّب اسم قرية أو أضف النشاط.</div>`:''}
 <div class="grid">${r.regions.map(x=>`<a class="card" href="#/r/${x.id}"><h3>${esc(x.name_ar)}</h3>${badge(x.status)}</a>`).join('')}${r.businesses.map(bizCard).join('')}</div>`}
async function add(){setSEO('أضف نشاطك');const vs=await api('/regions?level=village'),us=await api('/regions?level=local_unit'),ds=await api('/regions?level=district'),sh=await api('/regions?level=shiyakha'),cats=await api('/categories');
 const pre=new URLSearchParams((location.hash.split('?')[1]||'')).get('region')||'';
 app.innerHTML=`<h2>أضف نشاطك التجاري</h2><p class="note">يُراجع طلبك من الإدارة قبل النشر، ولا يظهر مباشرة.</p>
 <form id="af"><input name="name_ar" placeholder="اسم النشاط" required maxlength="120"><select name="region_id" required><option value="">اختر الحي أو القرية</option>${[['مدينة المحلة الكبرى - الأحياء',ds],['مدينة المحلة الكبرى - الشياخات',sh],['الوحدات المحلية',us],['القرى',vs]].map(g=>g[1].length?`<optgroup label="${g[0]}">${g[1].map(v=>`<option value="${v.id}" ${String(v.id)===pre?'selected':''}>${esc(v.name_ar)}</option>`).join('')}</optgroup>`:'').join('')}</select><select name="category_id"><option value="">القسم</option>${cats.map(c=>`<option value="${c.id}">${esc(c.name_ar)}</option>`).join('')}</select><input name="address" placeholder="العنوان"><textarea name="description" placeholder="وصف مختصر" maxlength="1000"></textarea><input name="phone" placeholder="رقم الهاتف" inputmode="tel">
 <h3>صور النشاط <small class="note">(اختياري، حتى 10 صور، كل صورة حتى 5MB)</small></h3>
 <div id="dz" class="dz">اسحب الصور هنا أو</div>
 <input type="file" id="pf" accept=".jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden>
 <input type="file" id="pc" accept="image/*" capture="environment" hidden>
 <p><button type="button" class="btn" id="pfb">إضافة صور النشاط</button> <button type="button" class="btn" id="pcb">فتح الكاميرا</button> <span class="note" id="pcn">0 صورة</span></p>
 <div id="pg" class="pg"></div><p id="pmsg" class="note"></p>
 <button class="p">إرسال للمراجعة</button><p id="msg"></p></form>`;
 let PH=[];
 const OKT=['image/jpeg','image/png','image/webp'],MAXB=5*1048576,MAXN=10;
 const rnd=()=>{$('#pcn').textContent=PH.length+' صورة';
  $('#pg').innerHTML=PH.map((f,i)=>`<div class="pitem${f.err?' perr':''}"><img src="${f.url}" alt=""><div class="pctl"><button type="button" data-pr="${i}" title="رئيسية">${f.primary?'★':'☆'}</button><button type="button" data-up="${i}" ${i?'':'disabled'}>↑</button><button type="button" data-dn="${i}" ${i<PH.length-1?'':'disabled'}>↓</button><button type="button" data-rm="${i}">✕</button></div>${f.primary?'<span class="pprim">رئيسية</span>':''}${f.err?`<span class="perrtxt">${esc(f.err)}</span>`:''}</div>`).join('');
  document.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{URL.revokeObjectURL(PH[+b.dataset.rm].url);PH.splice(+b.dataset.rm,1);if(!PH.some(x=>x.primary)&&PH[0])PH[0].primary=true;rnd()});
  document.querySelectorAll('[data-pr]').forEach(b=>b.onclick=()=>{PH.forEach((x,j)=>x.primary=j===+b.dataset.pr);rnd()});
  document.querySelectorAll('[data-up]').forEach(b=>b.onclick=()=>{const i=+b.dataset.up;[PH[i-1],PH[i]]=[PH[i],PH[i-1]];rnd()});
  document.querySelectorAll('[data-dn]').forEach(b=>b.onclick=()=>{const i=+b.dataset.dn;[PH[i+1],PH[i]]=[PH[i],PH[i+1]];rnd()})};
 const addF=fs=>{for(const f of fs){if(PH.length>=MAXN){$('#pmsg').textContent='الحد الأقصى 10 صور';break}
   if(!OKT.includes(f.type)){$('#pmsg').textContent='صيغة غير مدعومة: '+(f.name||'');continue}
   if(f.size>MAXB){$('#pmsg').textContent='صورة أكبر من 5MB: '+(f.name||'');continue}
   PH.push({file:f,url:URL.createObjectURL(f),primary:PH.length===0})}rnd()};
 $('#pfb').onclick=()=>$('#pf').click();$('#pcb').onclick=()=>$('#pc').click();
 $('#pf').onchange=e=>{addF(e.target.files);e.target.value=''};$('#pc').onchange=e=>{addF(e.target.files);e.target.value=''};
 const dz=$('#dz');dz.onclick=()=>$('#pf').click();
 dz.ondragover=e=>{e.preventDefault();dz.classList.add('over')};dz.ondragleave=()=>dz.classList.remove('over');
 dz.ondrop=e=>{e.preventDefault();dz.classList.remove('over');addF(e.dataTransfer.files)};
 const upOne=(f,sg,onp)=>new Promise((res,rej)=>{const fd=new FormData();fd.append('file',f.file);fd.append('api_key',sg.key);fd.append('timestamp',sg.timestamp);fd.append('signature',sg.signature);fd.append('folder',sg.folder);
  const x=new XMLHttpRequest();x.open('POST','https://api.cloudinary.com/v1_1/'+sg.cloud+'/image/upload');
  x.upload.onprogress=e=>{if(e.lengthComputable)onp(e.loaded/e.total)};
  x.onload=()=>{try{const j=JSON.parse(x.responseText);x.status<300?res(j):rej(j.error&&j.error.message||'رفض الخادم')}catch(e){rej('استجابة غير صالحة')}};
  x.onerror=()=>rej('انقطع الاتصال');x.ontimeout=()=>rej('انتهت المهلة');x.timeout=6e4;x.send(fd)});
 const uploadAll=async bid=>{const items=[...PH].sort((a,b)=>(b.primary?1:0)-(a.primary?1:0));let okc=0;
  for(const f of items){f.err=null;
   try{const sgr=await fetch('/api/uploads/sign',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({business_id:bid})});
    const sg=await sgr.json();if(!sgr.ok)throw sg.error||'تعذر التوقيع';
    const j=await upOne(f,sg,p=>{f.pct=Math.round(p*100)});
    const rg=await fetch('/api/businesses/'+bid+'/images',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({public_id:j.public_id,url:j.secure_url,bytes:j.bytes,format:j.format,width:j.width,height:j.height,alt_text:($('#af').name_ar.value||'')})});
    if(!rg.ok)throw (await rg.json()).error||'تعذر التسجيل';okc++}
   catch(e){f.err=String(e)}}
  rnd();return okc};
 $('#af').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));f.region_id=+f.region_id;f.category_id=f.category_id?+f.category_id:undefined;
  const r=await fetch('/api/submissions',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(f)});
  if(!r.ok){$('#msg').textContent='تعذر الإرسال، راجع البيانات.';return}
  const bid=(await r.json()).id;
  if(PH.length){$('#msg').textContent='تم تسجيل النشاط، جاري رفع الصور…';const okc=await uploadAll(bid);const bad=PH.filter(x=>x.err);
   $('#msg').textContent=bad.length?`أُرسل النشاط. رُفعت ${okc} صورة وفشلت ${bad.length} — يمكنك إعادة المحاولة.`:'تم الإرسال مع '+okc+' صورة، سيظهر بعد موافقة الإدارة.';
   if(bad.length){const rb=document.createElement('button');rb.className='btn';rb.textContent='إعادة رفع الفاشلة';rb.onclick=async()=>{rb.disabled=true;await uploadAll(bid);rb.disabled=false;$('#msg').textContent=PH.some(x=>x.err)?'ما زالت بعض الصور فاشلة':'اكتمل رفع الصور'};$('#msg').after(rb)}}
  else $('#msg').textContent='تم الإرسال، سيظهر بعد موافقة الإدارة.'}}
function about(){setSEO('عن الدليل');app.innerHTML=`<h2>عن الدليل</h2><p>دليل رقمي لمدينة ومركز المحلة الكبرى. نسجّل مصدر كل قرية وتاريخ التحقق منها، ونفصل بين البيانات الموثقة والمنقولة والتي تنتظر المراجعة. لا نعرض تقييمات أو أنشطة وهمية.</p>`}

async function bizPage(id){const b=await api('/businesses/'+id);if(b.error){app.innerHTML='<div class="empty">النشاط غير موجود أو لم يُنشر بعد</div>';return}
 setSEO(b.name_ar,b.description||('نشاط في '+b.region_name));const OP={open:'يعمل',temporarily_closed:'مغلق مؤقتًا',closed:'مغلق نهائيًا'};
 const ld={'@context':'https://schema.org','@type':'LocalBusiness',name:b.name_ar,address:{'@type':'PostalAddress',streetAddress:b.address||'',addressLocality:b.region_name,addressCountry:'EG'},telephone:b.phone||undefined};
 app.innerHTML=`<h1>${esc(b.name_ar)} ${b.verified?'<span class="badge b-confirmed_official">نشاط موثق</span>':''}</h1><p>${esc(b.category_name||'')} · <a href="#/r/${b.region_id}">${esc(b.region_name)}</a> · ${OP[b.operating]}</p>
 <p>${esc(b.description||'')}</p><p>${esc(b.address||'')}</p><p>${b.hours?'ساعات العمل: '+esc(b.hours):''}</p>
 <p>${b.phone?`<a class="btn" href="tel:${esc(b.phone)}">اتصال</a> `:''}${b.whatsapp?`<a class="btn" href="https://wa.me/${esc(String(b.whatsapp).replace(/\D/g,''))}" rel="noopener">واتساب</a> `:''}${b.lat!=null?`<a class="btn" href="https://www.openstreetmap.org/?mlat=${+b.lat}&mlon=${+b.lon}#map=17/${+b.lat}/${+b.lon}" rel="noopener" target="_blank">الاتجاهات</a>`:''}</p>
 <p class="note">آخر تحديث: ${esc(String(b.updated_at).slice(0,10))} · مصدر البيانات: ${esc(b.data_origin)}</p>`;
 const IM=(b.images||[]);
 if(IM.length){const pr=IM[0];
  app.insertAdjacentHTML('afterbegin',`<div class="gl"><img id="gmain" src="${cldT(pr.url,'w_1200,c_limit,f_auto')}" ${pr.width?`width="${pr.width}" height="${pr.height}"`:''} alt="${esc(pr.alt_text||b.name_ar)}" style="cursor:zoom-in">
  ${IM.length>1?`<div class="gth">${IM.map((im,i)=>`<img src="${cldT(im.url,'w_200,h_200,c_fill,f_auto')}" data-gi="${i}" loading="lazy" alt="${esc(im.alt_text||b.name_ar+' '+(i+1))}">`).join('')}</div>`:''}</div>`);
  let gi=0;const show=i=>{gi=(i+IM.length)%IM.length;const im=IM[gi];$('#gmain').src=cldT(im.url,'w_1200,c_limit,f_auto');$('#gmain').alt=im.alt_text||b.name_ar};
  document.querySelectorAll('[data-gi]').forEach(t=>t.onclick=()=>show(+t.dataset.gi));
  const lb=document.createElement('div');lb.className='lb';lb.hidden=true;lb.innerHTML=`<button class="lbx">✕</button><button class="lbp">›</button><img alt=""><button class="lbn">‹</button>`;
  document.body.appendChild(lb);const lbImg=lb.querySelector('img');
  const open=i=>{gi=i;lbImg.src=cldT(IM[gi].url,'w_1600,c_limit,f_auto');lb.hidden=false};
  lb.querySelector('.lbx').onclick=()=>lb.hidden=true;
  lb.querySelector('.lbp').onclick=()=>{gi=(gi+1)%IM.length;lbImg.src=cldT(IM[gi].url,'w_1600,c_limit,f_auto')};
  lb.querySelector('.lbn').onclick=()=>{gi=(gi-1+IM.length)%IM.length;lbImg.src=cldT(IM[gi].url,'w_1600,c_limit,f_auto')};
  lb.onclick=e=>{if(e.target===lb)lb.hidden=true};
  let tx=0;lb.ontouchstart=e=>tx=e.touches[0].clientX;
  lb.ontouchend=e=>{const d=e.changedTouches[0].clientX-tx;if(Math.abs(d)>50)(d<0?lb.querySelector('.lbp'):lb.querySelector('.lbn')).click()};
  $('#gmain').onclick=()=>open(gi)}
 else app.insertAdjacentHTML('afterbegin','<div class="glempty">🏪 لا توجد صور لهذا النشاط بعد</div>');
 const sc=document.createElement('script');sc.type='application/ld+json';sc.textContent=JSON.stringify(ld);document.head.appendChild(sc)}
async function cat(id){const cs=await api('/categories'),c=cs.find(x=>x.id===id);setSEO(c?c.name_ar:'قسم');const bs=await api('/businesses?category='+id);
 app.innerHTML=`<h2>${esc(c?c.name_ar:'')}</h2>${bs.length?`<div class="grid">${bs.map(bizCard).join('')}</div>`:'<div class="empty">لا توجد أنشطة منشورة في هذا القسم بعد.</div>'}`}
async function mapPage(){setSEO('الخريطة');const d=await api('/map');
 app.innerHTML=`<h2>الخريطة</h2><p class="note">${esc(d.note)}. لا تُرسم حدود إدارية.</p><div id="map" style="height:70vh;border-radius:12px"></div>`;
 await loadLeaflet();const m=L.map('map').setView([31.0,31.13],11);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'© مساهمو OpenStreetMap'}).addTo(m);
 d.points.forEach(p=>L.marker([p.lat,p.lon]).addTo(m).bindPopup(`<a href="#/r/${p.id}">${esc(p.name_ar)}</a><br>${esc(ST[p.status]||'')}`));
 d.businesses.forEach(p=>L.marker([p.lat,p.lon]).addTo(m).bindPopup(`<a href="#/b/${p.id}">${esc(p.name_ar)}</a>`))}
function loadLeaflet(){return new Promise(r=>{if(window.L)return r();const l=document.createElement('link');l.rel='stylesheet';l.href='/vendor/leaflet.css';document.head.appendChild(l);const s=document.createElement('script');s.src='/vendor/leaflet.js';s.onload=r;document.head.appendChild(s)})}
const tok=()=>sessionStorage.getItem('tk');
const aapi=(p,o={})=>fetch('/api'+p,{...o,headers:{'content-type':'application/json',authorization:'Bearer '+tok()},body:o.body&&JSON.stringify(o.body)}).then(async r=>({s:r.status,j:await r.json().catch(()=>null)}));
async function admin(){setSEO('لوحة الإدارة');
 if(!tok()){app.innerHTML=`<h2>دخول الإدارة</h2><form id="lf"><input name="email" type="email" placeholder="البريد" required autocomplete="username"><input name="password" type="password" placeholder="كلمة المرور" required autocomplete="current-password"><button class="p">دخول</button><p id="msg"></p></form>`;
  $('#lf').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const r=await fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(f)});const j=await r.json();if(r.ok){sessionStorage.setItem('tk',j.token);admin()}else $('#msg').textContent=r.status===429?'محاولات كثيرة — انتظر دقيقة وحاول مرة أخرى':(r.status===403?'الحساب موقوف — راجع إدارة الدليل':'بيانات الدخول غير صحيحة')};return}
 const me=await aapi('/admin/me');if(me.s!==200){sessionStorage.removeItem('tk');return admin()}
 if(me.j.must_change_password){app.innerHTML=`<h2>يجب تغيير كلمة المرور</h2><p class="note">هذا أول دخول لهذا الحساب — عيّن كلمة مرور جديدة (10+ أحرف) للمتابعة. لن تفتح اللوحة قبل ذلك.</p><form id="mcf"><input name="old_password" type="password" placeholder="كلمة المرور المؤقتة" required autocomplete="current-password"><input name="new_password" type="password" placeholder="كلمة المرور الجديدة" required minlength="10" autocomplete="new-password"><button class="p">تغيير والمتابعة</button><p id="mcmsg"></p></form><p><button id="lo2">خروج</button></p>`;
  $('#lo2').onclick=()=>{sessionStorage.removeItem('tk');admin()};
  $('#mcf').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const r=await aapi('/auth/change-password',{method:'POST',body:f});if(r.s===200){admin()}else $('#mcmsg').textContent=r.s===401?'كلمة المرور المؤقتة غير صحيحة':'تعذر التغيير — تأكد أن الجديدة 10 أحرف على الأقل'};return}
 const P=pp=>me.j.perms&&(me.j.perms.includes('*')||me.j.perms.includes(pp));window._P=P;
 const canReview=P('biz.review'),canBiz=P('biz.view'),canAdd=P('biz.add');
 const pend=canReview?((await aapi('/admin/pending')).j||[]):[],all=canBiz?((await aapi('/admin/businesses')).j||[]):[];const isAdm=['super_admin','admin'].includes(me.j.role);
 let statsHtml='';if(P('reports.stats')){const st=(await aapi('/admin/stats')).j;const cnt=(arr,k)=>{const x=(arr||[]).find(y=>y.level===k||y.state===k||y.status===k);return x?x.c:0};
  statsHtml=`<div class="grid"><div class="card"><b>${cnt(st.regions,'village')}</b><br><span class="note">قرية</span></div><div class="card"><b>${cnt(st.regions,'shiyakha')}</b><br><span class="note">شياخة</span></div><div class="card"><b>${st.pending}</b><br><span class="note">طلب معلق</span></div><div class="card"><b>${cnt(st.businesses,'published')}</b><br><span class="note">نشاط منشور</span></div><div class="card"><b>${(st.users||[]).reduce((a2,x)=>a2+ +x.c,0)}</b><br><span class="note">مشرف</span></div></div>`}
 app.innerHTML=`<h2>لوحة الإدارة <small class="note">${esc(me.j.email)} · ${esc(me.j.role)}</small></h2>${adminNav()}${statsHtml}<p><button class="p" id="lo">خروج</button> ${isAdm?'<a class="btn" id="exp" href="#">تصدير الجغرافيا CSV</a> <a class="btn" href="#/admin/audit">سجل التدقيق</a>':''}</p>
 ${canReview?`<h3>طلبات بانتظار المراجعة (${pend.length})</h3><div class="grid">${pend.map(b=>`<div class="card"><h3>${esc(b.name_ar)}</h3><p class="note">${esc(b.address||'')} ${esc(b.phone||'')}</p><button class="p" data-a="approve" data-id="${b.id}">اعتماد</button> <button data-a="reject" data-id="${b.id}">رفض</button></div>`).join('')||'<div class="empty">لا توجد طلبات</div>'}</div>`:''}
 ${canBiz?`<h3>الأنشطة (${all.length})</h3><div class="grid">${all.map(b=>`<div class="card"><h3>${esc(b.name_ar)}</h3><span class="badge">${esc(b.state)}</span> ${b.verified?'موثق':''}</div>`).join('')||'<div class="empty">لا توجد أنشطة</div>'}</div>`:''}
 <h3>تغيير كلمة المرور</h3><form id="pwf"><input name="old_password" type="password" placeholder="كلمة المرور الحالية" required autocomplete="current-password"><input name="new_password" type="password" placeholder="كلمة المرور الجديدة (10 أحرف على الأقل)" required minlength="10" autocomplete="new-password"><button class="p">تغيير</button><p id="pwmsg"></p></form>
 ${canAdd?`<h3>إضافة نشاط</h3><form id="nf"><input name="name_ar" placeholder="الاسم" required><input name="region_id" type="number" placeholder="رقم القرية/المنطقة" required><input name="address" placeholder="العنوان"><input name="phone" placeholder="الهاتف"><input name="source_note" placeholder="مصدر المعلومة (مطلوب)" required><button class="p">حفظ ونشر</button><p id="m2"></p></form>`:''}`;
 $('#lo').onclick=()=>{sessionStorage.removeItem('tk');admin()};
 document.querySelectorAll('[data-a]').forEach(b=>b.onclick=async()=>{await aapi(`/admin/businesses/${b.dataset.id}/${b.dataset.a}`,{method:'POST'});admin()});
 const nf=$('#nf');if(nf)nf.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));f.region_id=+f.region_id;const r=await aapi('/admin/businesses',{method:'POST',body:f});$('#m2').textContent=r.s===201?'تم':'تعذر الحفظ ('+r.s+')';if(r.s===201)admin()};
 $('#pwf').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const r=await aapi('/auth/change-password',{method:'POST',body:f});$('#pwmsg').textContent=r.s===200?'تم تغيير كلمة المرور':(r.s===401?'كلمة المرور الحالية غير صحيحة':'تعذر التغيير - تأكد من طول كلمة المرور');if(r.s===200)$('#pwf').reset()};
 const ex=$('#exp');if(ex)ex.onclick=async ev=>{ev.preventDefault();const r=await fetch('/api/admin/export.csv',{headers:{authorization:'Bearer '+tok()}});const u=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=u;a.download='geo.csv';a.click()}}
async function audit(){const r=await aapi('/admin/audit');app.innerHTML=`<h2>سجل التدقيق</h2><div class="grid">${(r.j||[]).map(x=>`<div class="card">${esc(x.action)} · ${esc(x.table_name)} ${x.row_id?'#'+x.row_id:''}<br><span class="note">${esc(x.user_name||x.user_email||'نظام')} · ${esc(String(x.at).slice(0,19).replace('T',' '))}${x.ip?' · '+esc(x.ip):''}${x.result&&x.result!=='ok'?' · '+esc(x.result):''}</span></div>`).join('')||'<div class="empty">لا يوجد</div>'}</div>`}
function route(){const h=location.hash.slice(1)||'/';const[p]=h.split('?');const m=p.split('/');
 if(p==='/')home();else if(m[1]==='villages')villages();else if(m[1]==='r')region(+m[2]);else if(m[1]==='search')search(decodeURIComponent(m[2]||''));else if(m[1]==='add')add();else if(m[1]==='about')about();else if(m[1]==='b')bizPage(+m[2]);else if(m[1]==='cat')cat(+m[2]);else if(m[1]==='map')mapPage();else if(m[1]==='admin'&&m[2]==='audit')audit();else if(m[1]==='admin'&&m[2]==='geo')geoPage();else if(m[1]==='admin'&&m[2]==='review')reviewPage();else if(m[1]==='admin'&&m[2]==='media')mediaPage();else if(m[1]==='admin'&&m[2]==='import')importPage();else if(m[1]==='admin'&&m[2]==='users')usersPage();else if(m[1]==='admin')admin();else home()}
addEventListener('hashchange',route);route();
let sgT;document.addEventListener('input',e=>{if(e.target.id!=='q')return;clearTimeout(sgT);const q=e.target.value.trim();if(q.length<2)return;sgT=setTimeout(async()=>{try{const s=await api('/search/suggest?q='+encodeURIComponent(q));$('#sugg').innerHTML=s.map(x=>`<option value="${esc(x.name_ar)}">`).join('')}catch{}},250)});

function adminNav(){const P=window._P||(x=>false);return `<p class="adminnav">${P('geo.view')?'<a class="btn" href="#/admin/geo">المناطق والقرى</a> <a class="btn" href="#/admin/review">مراجعة البيانات الجغرافية</a>':''} ${P('media.view')?'<a class="btn" href="#/admin/media">إدارة الصور</a>':''} ${P('activities.import')?'<a class="btn" href="#/admin/import">استيراد الأنشطة</a>':''} ${P('users.view')?'<a class="btn" href="#/admin/users">المشرفون والصلاحيات</a>':''} ${P('reports.audit')?'<a class="btn" href="#/admin/audit">سجل التدقيق</a>':''}</p>`}

function permBoxes(sel,cat,checked){const el=document.querySelector(sel);el.innerHTML=cat.map(c=>`<label style="display:inline-block;min-width:45%;font-size:13px"><input type="checkbox" value="${c.key}" ${checked&&checked.includes(c.key)?'checked':''}> ${esc(c.label_ar)}</label>`).join('');return el}
const boxVals=el=>[...el.querySelectorAll('input[type=checkbox]:checked')].map(i=>i.value);

async function geoPage(){setSEO('إدارة المناطق');const me=await aapi('/admin/me');if(me.s!==200)return admin();window._P=pp=>me.j.perms.includes('*')||me.j.perms.includes(pp);const P=window._P;
 if(!P('geo.view')){app.innerHTML='<h2>لا صلاحية</h2>';return}
 const regions=await api('/regions');
 const lvOpts=[['city','مدينة'],['district','حي'],['shiyakha','شياخة'],['local_unit','وحدة محلية'],['village','قرية'],['izba','عزبة']];
 const parentLevels=['markaz','city','district','shiyakha','local_unit','village'];
 app.innerHTML=`<h2>إدارة المدن والأحياء والقرى</h2>${adminNav()}
 <input id="gq" placeholder="بحث بالاسم"><div id="glist"></div>
 ${P('geo.add_village')||P('geo.add_city')||P('geo.manage_districts')?`<h3>إضافة منطقة</h3><form id="gf" style="display:grid;gap:8px;grid-template-columns:1fr 1fr"><select name="level">${lvOpts.map(o=>`<option value="${o[0]}" ${o[0]==='village'?'selected':''}>${o[1]}</option>`).join('')}</select><select name="parent_id">${regions.filter(r=>parentLevels.includes(r.level)).map(r=>`<option value="${r.id}">${esc(r.name_ar)} (${esc(LV[r.level]||r.level)})</option>`).join('')}</select><input name="name_ar" placeholder="الاسم بالعربية" required><select name="status">${Object.entries(VST).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><input name="lat" placeholder="خط العرض (اختياري)"><input name="lon" placeholder="خط الطول (اختياري)"><button class="p">إضافة</button></form><p id="gmsg"></p>`:''}
 ${P('content.import')?`<h3>استيراد CSV</h3><p class="note">الصيغة: parent_id,level,name_ar,status — سطر واحد لكل منطقة</p><form id="imp"><textarea name="csv" rows="4" style="width:100%" placeholder="57,village,مثال,unverified"></textarea><button class="p">استيراد</button><p id="imsg"></p></form>`:''}
 ${P('content.export')?`<p><button class="btn" id="gexp">تصدير الأنشطة CSV</button></p>`:''}`;
 const render=list=>{$('#glist').innerHTML='<div class="grid">'+list.map(r=>`<div class="card"><b>${esc(r.name_ar)}</b> <span class="badge">${esc(LV[r.level]||r.level)}</span><br><span class="note">#${r.id} · ${esc(VST[r.status]||r.status)}</span><br><button data-edit="${r.id}" type="button">تعديل</button> <button data-hist="${r.id}" type="button">السجل</button> <button data-del="${r.id}" type="button">حذف</button><div id="re-${r.id}"></div></div>`).join('')+'</div>';
  document.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{if(!confirm('تأكيد حذف المنطقة؟'))return;const r=await aapi('/admin/regions/'+b.dataset.del,{method:'DELETE',body:{confirm:'YES'}});if(r.s!==200)alert(r.j&&r.j.error==='has children or businesses'?'لا يمكن الحذف: لها توابع أو أنشطة مسجلة ('+(r.j&&r.j.children||0)+' تابع / '+(r.j&&r.j.businesses||0)+' نشاط)':'تعذر الحذف ('+r.s+')');geoPage()});
  document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=async()=>{const full=await aapi('/admin/regions/'+b.dataset.edit);const r=(full.s===200&&full.j)||regions.find(x=>x.id===+b.dataset.edit);const el=document.getElementById('re-'+r.id);
   el.innerHTML=`<div style="border:1px solid #555;padding:8px;margin-top:6px;border-radius:8px"><input id="rn-${r.id}" value="${esc(r.name_ar)}" placeholder="الاسم"><input id="ra-${r.id}" value="${esc(r.alt_name||'')}" placeholder="اسم بديل/متداول"><select id="rl-${r.id}">${regions.filter(p=>['markaz','city','district','shiyakha','local_unit','village'].includes(p.level)).map(p=>`<option value="${p.id}" ${p.id===r.parent_id?'selected':''}>${esc(p.name_ar)} (${esc(LV[p.level]||p.level)})</option>`).join('')}</select><select id="rs-${r.id}">${Object.entries(VST).map(([kk,vv])=>`<option value="${kk}" ${kk===r.status?'selected':''}>${vv}</option>`).join('')}</select><input id="rsn-${r.id}" value="${esc(r.source_name||'')}" placeholder="المصدر الجغرافي"><input id="rsu-${r.id}" value="${esc(r.source_url||'')}" placeholder="رابط المصدر"><input id="rla-${r.id}" value="${r.lat??''}" placeholder="خط العرض"><input id="rlo-${r.id}" value="${r.lon??''}" placeholder="خط الطول"><input id="rno-${r.id}" value="${esc(r.notes||'')}" placeholder="ملاحظات الإدارة"><input id="rre-${r.id}" placeholder="سبب التعديل (يُسجل في السجل)"><button class="p" id="rsv-${r.id}" type="button">حفظ التعديلات</button> <button id="run-${r.id}" type="button">تراجع عن آخر تعديل</button> <span id="rmsg-${r.id}" class="note"></span></div>`;
   document.getElementById('rsv-'+r.id).onclick=async()=>{const body={name_ar:document.getElementById('rn-'+r.id).value,alt_name:document.getElementById('ra-'+r.id).value||undefined,parent_id:+document.getElementById('rl-'+r.id).value,status:document.getElementById('rs-'+r.id).value,source_name:document.getElementById('rsn-'+r.id).value||undefined,source_url:document.getElementById('rsu-'+r.id).value||undefined,lat:document.getElementById('rla-'+r.id).value||undefined,lon:document.getElementById('rlo-'+r.id).value||undefined,notes:document.getElementById('rno-'+r.id).value||undefined,reason:document.getElementById('rre-'+r.id).value||undefined};
    const rr=await aapi('/admin/regions/'+r.id,{method:'PATCH',body});document.getElementById('rmsg-'+r.id).textContent=rr.s===200?'تم الحفظ':(rr.j&&rr.j.error?rr.j.error:'تعذر ('+rr.s+')');if(rr.s===200)setTimeout(geoPage,700)};
   document.getElementById('run-'+r.id).onclick=async()=>{if(!confirm('استعادة البيانات قبل آخر تعديل؟'))return;const rr=await aapi('/admin/regions/'+r.id+'/undo',{method:'POST',body:{}});document.getElementById('rmsg-'+r.id).textContent=rr.s===200?'تم التراجع':(rr.s===404?'لا يوجد سجل سابق':'تعذر');if(rr.s===200)setTimeout(geoPage,700)}});
  document.querySelectorAll('[data-hist]').forEach(b=>b.onclick=async()=>{const hh=await aapi('/admin/regions/'+b.dataset.hist+'/history');const el=document.getElementById('re-'+b.dataset.hist);
   el.innerHTML='<div style="border:1px solid #555;padding:8px;margin-top:6px;border-radius:8px">'+(hh.j&&hh.j.length?hh.j.map(x=>`<p class="note">${esc(String(x.changed_at).slice(0,16).replace('T',' '))} · ${esc(x.user_name||x.user_email||'نظام')}${x.reason?' · '+esc(x.reason):''}<br>من: ${esc((x.old||{}).name_ar||'')} (${esc(VST[(x.old||{}).status]||(x.old||{}).status||'')}) ← إلى: ${esc((x.new||{}).name_ar||'')} (${esc(VST[(x.new||{}).status]||(x.new||{}).status||'')})</p>`).join(''):'<p class="note">لا يوجد سجل تعديلات</p>')+'</div>'})};
 render(regions.slice().reverse().slice(0,48));
 $('#gq').oninput=e=>{const v=arNormJs(e.target.value);render(regions.filter(r=>arNormJs(r.name_ar).includes(v)).slice(0,48))};
 const gf=$('#gf');if(gf)gf.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(gf));f.parent_id=+f.parent_id;if(!f.lat)delete f.lat;if(!f.lon)delete f.lon;const r=await aapi('/admin/regions',{method:'POST',body:f});$('#gmsg').textContent=r.s===201?'تمت الإضافة':(r.s===409?'الاسم مكرر في نفس النطاق':'تعذر ('+r.s+')');if(r.s===201)geoPage()};
 const imp=$('#imp');if(imp)imp.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(imp));const r=await aapi('/admin/import/regions',{method:'POST',body:f});$('#imsg').textContent=r.s===200?`أُدخل ${r.j.inserted} · تخطى ${r.j.skipped} · أخطاء ${r.j.errors.length}`:'تعذر ('+r.s+')';if(r.s===200)geoPage()};
 const gx=$('#gexp');if(gx)gx.onclick=async()=>{const r=await fetch('/api/admin/export-businesses.csv',{headers:{authorization:'Bearer '+tok()}});const u=URL.createObjectURL(await r.blob());const a=document.createElement('a');a.href=u;a.download='businesses.csv';a.click()}}

async function usersPage(){setSEO('إدارة المشرفين');const me=await aapi('/admin/me');if(me.s!==200)return admin();window._P=pp=>me.j.perms.includes('*')||me.j.perms.includes(pp);const P=window._P;
 if(!P('users.view')){app.innerHTML='<h2>لا صلاحية</h2>';return}
 const users=(await aapi('/admin/users')).j||[],roles=(await aapi('/admin/roles')).j||[],cat=(await aapi('/admin/permissions')).j||[];
 const STU={active:'نشط',suspended:'موقوف',pending:'بانتظار التفعيل'};
 app.innerHTML=`<h2>إدارة المشرفين والصلاحيات</h2>${adminNav()}
 ${P('users.add')?`<h3>إضافة مشرف</h3><form id="uf" style="display:grid;gap:8px;grid-template-columns:1fr 1fr"><input name="email" type="email" placeholder="البريد الإلكتروني" required><input name="name" placeholder="الاسم"><input name="password" type="text" placeholder="كلمة مرور مؤقتة (10+ أحرف)" required minlength="10"><select name="role_id">${roles.map(r=>`<option value="${r.id}">${esc(r.name_ar)}</option>`).join('')}</select><button class="p">إنشاء الحساب</button></form><p class="note">يُطلب منه تغيير كلمة المرور عند أول دخول. إرسال دعوة بالبريد غير متاح حالياً — لا توجد خدمة بريد مربوطة، فتُسلم كلمة المرور يدوياً.</p><p id="umsg"></p>`:''}
 <h3>المشرفون (${users.length})</h3><div class="grid">${users.map(u=>`<div class="card"><b>${esc(u.name||u.email)}</b> <span class="badge">${esc(STU[u.status]||u.status)}</span><br><span class="note">${esc(u.email)} · ${esc((roles.find(r=>r.id===u.role_id)||{}).name_ar||u.role)}</span><br><span class="note">أُنشئ ${esc(String(u.created_at||'').slice(0,10))} · آخر دخول ${u.last_login?esc(String(u.last_login).slice(0,16).replace('T',' ')):'لم يدخل بعد'}</span><br>
 <label>الدور <select data-role="${u.id}">${roles.map(r=>`<option value="${r.id}" ${r.id===u.role_id?'selected':''}>${esc(r.name_ar)}</option>`).join('')}</select></label>
 <label>الحالة <select data-st="${u.id}">${['active','suspended','pending'].map(s=>`<option value="${s}" ${s===u.status?'selected':''}>${STU[s]}</option>`).join('')}</select></label><br>
 <button type="button" data-perms="${u.id}">الصلاحيات الفردية</button> <button type="button" data-rst="${u.id}">إعادة تعيين كلمة المرور</button> <button type="button" data-udel="${u.id}">حذف</button>
 <div id="pu-${u.id}"></div></div>`).join('')}</div>
 <h3>الأدوار</h3><div class="grid">${roles.map(r=>`<div class="card"><b>${esc(r.name_ar)}</b> <span class="badge">${esc(r.slug)}</span>${r.is_system?' <span class="note">نظامي</span>':''}<br><span class="note">${r.perms.includes('*')?'كل الصلاحيات':r.perms.length+' صلاحية'}</span><br>${P('users.roles')&&r.slug!=='super_admin'?`<button type="button" data-redit="${r.id}">تعديل الصلاحيات</button>`:''}</div>`).join('')}</div><div id="redit"></div>
 ${P('users.roles')?`<h3>دور جديد</h3><form id="rf"><input name="slug" placeholder="معرّف إنجليزي (مثال: editor)" required pattern="[a-z_]+"><input name="name_ar" placeholder="الاسم بالعربية" required><div id="rpc"></div><button class="p">إنشاء الدور</button><p id="rmsg"></p></form>`:''}`;
 const saveUser=async(id,body)=>{const r=await aapi('/admin/users/'+id,{method:'PATCH',body});if(r.s!==200)alert(r.j&&r.j.error?r.j.error:'تعذر الحفظ ('+r.s+')');return r.s===200};
 document.querySelectorAll('[data-role]').forEach(s=>s.onchange=async()=>{if(await saveUser(s.dataset.role,{role_id:+s.value}))usersPage()});
 document.querySelectorAll('[data-st]').forEach(s=>s.onchange=async()=>{if(await saveUser(s.dataset.st,{status:s.value}))usersPage()});
 document.querySelectorAll('[data-rst]').forEach(b=>b.onclick=async()=>{if(!confirm('إعادة تعيين كلمة المرور لهذا المشرف؟'))return;const r=await aapi('/admin/users/'+b.dataset.rst+'/reset-password',{method:'POST',body:{}});if(r.s===200)alert('كلمة المرور المؤقتة الجديدة (تظهر مرة واحدة فقط):\n\n'+r.j.temp_password+'\n\nستُطلب منه تغييرها عند أول دخول.');else alert(r.j&&r.j.error?r.j.error:'تعذر ('+r.s+')')});
 document.querySelectorAll('[data-udel]').forEach(b=>b.onclick=async()=>{if(!confirm('تأكيد حذف هذا المشرف نهائياً؟'))return;const r=await aapi('/admin/users/'+b.dataset.udel,{method:'DELETE',body:{confirm:'YES'}});if(r.s!==200)alert(r.j&&r.j.error?r.j.error:'تعذر ('+r.s+')');usersPage()});
 document.querySelectorAll('[data-perms]').forEach(b=>b.onclick=()=>{const u=users.find(x=>x.id===+b.dataset.perms);const role=roles.find(r=>r.id===u.role_id)||{perms:[]};
  const base=role.perms.includes('*')?cat.map(c=>c.key):role.perms;
  const eff=[...new Set([...base,...(u.extra_perms||[])])].filter(k=>!(u.denied_perms||[]).includes(k));
  const el=document.getElementById('pu-'+u.id);
  el.innerHTML=`<p class="note">العلامة = صلاحية فعالة لهذا المستخدم. التغيير عن الدور يُحفظ كاستثناء فردي.</p><div id="pb-${u.id}"></div><button type="button" class="p" id="ps-${u.id}">حفظ الاستثناءات</button> <button type="button" id="pa-${u.id}">تحديد الكل</button> <button type="button" id="pn-${u.id}">إلغاء الكل</button>`;
  permBoxes('#pb-'+u.id,cat,eff);
  document.getElementById('pa-'+u.id).onclick=()=>document.querySelectorAll('#pb-'+u.id+' input').forEach(i=>i.checked=true);
  document.getElementById('pn-'+u.id).onclick=()=>document.querySelectorAll('#pb-'+u.id+' input').forEach(i=>i.checked=false);
  document.getElementById('ps-'+u.id).onclick=async()=>{const now=boxVals(document.getElementById('pb-'+u.id));
   const extra=now.filter(k=>!base.includes(k)),denied=base.filter(k=>!now.includes(k));
   await saveUser(u.id,{extra_perms:extra,denied_perms:denied});usersPage()}});
 document.querySelectorAll('[data-redit]').forEach(b=>b.onclick=()=>{const r=roles.find(x=>x.id===+b.dataset.redit);const el=document.getElementById('redit');
  el.innerHTML=`<h3>تعديل صلاحيات: ${esc(r.name_ar)}</h3><div id="rpb"></div><button type="button" class="p" id="rps">حفظ</button>`;
  permBoxes('#rpb',cat,r.perms);
  document.getElementById('rps').onclick=async()=>{const rp=await aapi('/admin/roles/'+r.id,{method:'PATCH',body:{perms:boxVals(document.getElementById('rpb'))}});if(rp.s!==200)alert(rp.j&&rp.j.error?rp.j.error:'تعذر ('+rp.s+')');usersPage()}});
 const rf=$('#rf');if(rf){permBoxes('#rpc',cat,[]);rf.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(rf));f.perms=boxVals(document.getElementById('rpc'));const r=await aapi('/admin/roles',{method:'POST',body:f});$('#rmsg').textContent=r.s===201?'تم إنشاء الدور':(r.s===409?'المعرّف مستخدم':'تعذر ('+r.s+')');if(r.s===201)usersPage()}}
 const uf=$('#uf');if(uf)uf.onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(uf));f.role_id=+f.role_id;const r=await aapi('/admin/users',{method:'POST',body:f});$('#umsg').textContent=r.s===201?'تم إنشاء الحساب (بانتظار تفعيله عند أول دخول)':(r.s===409?'البريد مستخدم بالفعل':(r.j&&r.j.error?r.j.error:'تعذر ('+r.s+')'));if(r.s===201)usersPage()}}

async function reviewPage(){setSEO('مراجعة البيانات الجغرافية');const me=await aapi('/admin/me');if(me.s!==200)return admin();window._P=pp=>me.j.perms.includes('*')||me.j.perms.includes(pp);const P=window._P;
 if(!P('geo.view')&&!P('villages.view')&&!P('geography.manage')){app.innerHTML='<h2>لا صلاحية</h2>';return}
 const r=await aapi('/admin/regions-review');if(r.s!==200){app.innerHTML='<h2>تعذر التحميل</h2>';return}
 const d=r.j;const canVerify=P('villages.verify')||P('villages.edit')||P('geography.manage');
 const card=x=>`<label class="card" style="display:block"><input type="checkbox" class="bchk" value="${x.id}"> <b>${esc(x.name_ar)}</b> <span class="badge">${esc(LV[x.level]||x.level)}</span> <span class="badge">${esc(VST[x.status]||x.status)}</span><br><span class="note">#${x.id}${x.source_name?' · '+esc(x.source_name):''}${x.lat==null?' · بدون إحداثيات':''}</span></label>`;
 const sec=(t,arr)=>arr&&arr.length?`<h3>${t} (${arr.length})</h3><div class="grid">${arr.slice(0,60).map(card).join('')}</div>`:'';
 app.innerHTML=`<h2>مراجعة البيانات الجغرافية</h2>${adminNav()}
 <div class="grid"><div class="card"><b>${d.unverified.length}</b><br><span class="note">غير موثق</span></div><div class="card"><b>${d.under_review.length}</b><br><span class="note">قيد التحقق</span></div><div class="card"><b>${d.needs_correction.length}</b><br><span class="note">يحتاج تصحيح</span></div><div class="card"><b>${d.no_source.length}</b><br><span class="note">بدون مصدر</span></div><div class="card"><b>${d.no_coords.length}</b><br><span class="note">بدون إحداثيات</span></div><div class="card"><b>${d.duplicates.length}</b><br><span class="note">تكرار محتمل</span></div></div>
 ${canVerify?`<div class="card"><b>تغيير حالة جماعي</b><br><select id="bst">${Object.entries(VST).map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select><input id="bre" placeholder="سبب التغيير"><button class="p" id="bap">تطبيق على المحدد</button> <button id="ball" type="button">تحديد الكل</button><p id="bmsg" class="note"></p></div>`:''}
 ${d.duplicates.length?`<h3>سجلات مكررة محتملة</h3>${d.duplicates.map(x=>`<div class="card"><b>${esc(x.names[0])}</b> × ${x.c}<br><span class="note">المعرفات: ${x.ids.join(', ')}</span><br><input id="mt-${x.ids[0]}" placeholder="ادمج في معرف رقم" style="width:140px"><button data-merge="${x.ids.join(',')}" type="button">دمج</button><span class="note"> (يبقى السجل المستهدف وتنتقل إليه الأنشطة والتوابع)</span></div>`).join('')}`:''}
 ${sec('غير موثق',d.unverified)}${sec('قيد التحقق',d.under_review)}${sec('يحتاج تصحيح',d.needs_correction)}${sec('بدون مصدر',d.no_source)}${sec('بدون إحداثيات',d.no_coords)}`;
 const bap=$('#bap');if(bap){$('#ball').onclick=()=>document.querySelectorAll('.bchk').forEach(c=>c.checked=true);
  bap.onclick=async()=>{const ids=[...document.querySelectorAll('.bchk:checked')].map(c=>+c.value);if(!ids.length)return $('#bmsg').textContent='حدد سجلات أولاً';
   if(!confirm('تغيير حالة '+ids.length+' سجل؟'))return;
   const rr=await aapi('/admin/regions/bulk-status',{method:'POST',body:{ids,status:$('#bst').value,reason:$('#bre').value||undefined}});
   $('#bmsg').textContent=rr.s===200?`تم: ${rr.j.results.filter(x=>x.ok).length} · فشل: ${rr.j.results.filter(x=>!x.ok).length}`:'تعذر ('+rr.s+')';if(rr.s===200)setTimeout(reviewPage,800)}}
 document.querySelectorAll('[data-merge]').forEach(b=>b.onclick=async()=>{const ids=b.dataset.merge.split(',').map(Number);const t=+document.getElementById('mt-'+ids[0]).value||ids[1];
  const src=ids.find(x=>x!==t)||ids[0];const pv=await aapi('/admin/regions/merge',{method:'POST',body:{source_id:src,target_id:t}});
  if(pv.s!==200)return alert('تعذر الدمج ('+pv.s+')');
  if(!confirm(`دمج "${pv.j.source}" في "${pv.j.target}"؟ سينتقل: ${pv.j.children} تابع و ${pv.j.businesses} نشاط. لا يمكن التراجع عن الحذف.`))return;
  const rr=await aapi('/admin/regions/merge',{method:'POST',body:{source_id:src,target_id:t,confirm:'YES'}});
  alert(rr.s===200?'تم الدمج':'تعذر الدمج ('+rr.s+')');if(rr.s===200)reviewPage()})}

async function mediaPage(){setSEO('إدارة صور الأنشطة');const me=await aapi('/admin/me');if(me.s!==200)return admin();window._P=pp=>me.j.perms.includes('*')||me.j.perms.includes(pp);const P=window._P;
 if(!P('media.view')){app.innerHTML='<h2>لا صلاحية</h2>';return}
 const stf=(location.hash.split('st=')[1]||'').split('&')[0]||'pending';
 const r=await aapi('/admin/media'+(stf?'?status='+stf:''));if(r.s!==200){app.innerHTML='<h2>تعذر التحميل</h2>';return}
 const MST={pending:'قيد المراجعة',approved:'معتمدة',rejected:'مرفوضة'};
 const card=i=>`<div class="card mitem"><img src="${cldT(i.url,'w_300,h_200,c_fill,f_auto')}" loading="lazy" alt="${esc(i.alt_text||'')}">
 <b>${esc(i.business_name)}</b> ${i.is_primary?'<span class="badge">رئيسية</span>':''} <span class="badge">${MST[i.status]||i.status}</span><br>
 <span class="note">#${i.id} · ${esc(String(i.created_at).slice(0,10))} · ${esc(i.uploader_email||i.uploader_label||'')} ${i.bytes?'· '+Math.round(i.bytes/1024)+'KB':''}</span><br>
 ${P('media.review')&&i.status!=='approved'?`<button class="p" data-ap="${i.id}">اعتماد</button> `:''}${P('media.review')&&i.status!=='rejected'?`<button data-rj="${i.id}">رفض</button> `:''}${P('media.edit')&&!i.is_primary?`<button data-mp="${i.id}">★ رئيسية</button> `:''}${P('media.delete')?`<button data-md="${i.id}">حذف</button>`:''}</div>`;
 app.innerHTML=`<h2>إدارة صور الأنشطة</h2>${adminNav()}
 <p>${['pending','approved','rejected','all'].map(s=>`<a class="btn" href="#/admin/media?st=${s}">${MST[s]||'الكل'}</a>`).join(' ')}</p>
 <p class="note">${r.j.length} صورة</p>
 <div class="grid">${r.j.map(card).join('')||'<div class="empty">لا صور هنا</div>'}</div><p id="mmsg" class="note"></p>`;
 const act=async(id,fn)=>{const rr=await fn();if(rr.s===200||rr.s===204)mediaPage();else $('#mmsg').textContent='تعذر ('+rr.s+')'};
 document.querySelectorAll('[data-ap]').forEach(b=>b.onclick=()=>act(b.dataset.ap,id=>aapi('/admin/media/'+id,{method:'PATCH',body:{status:'approved'}})));
 document.querySelectorAll('[data-rj]').forEach(b=>b.onclick=()=>act(b.dataset.rj,id=>aapi('/admin/media/'+id,{method:'PATCH',body:{status:'rejected'}})));
 document.querySelectorAll('[data-mp]').forEach(b=>b.onclick=()=>act(b.dataset.mp,id=>aapi('/admin/media/'+id+'/primary',{method:'POST',body:{}})));
 document.querySelectorAll('[data-md]').forEach(b=>b.onclick=()=>{if(confirm('حذف الصورة نهائيًا من المعرض ومن التخزين؟'))act(b.dataset.md,id=>aapi('/admin/media/'+id,{method:'DELETE'}))})}

async function importPage(){setSEO('استيراد الأنشطة بالجملة');const me=await aapi('/admin/me');if(me.s!==200)return admin();window._P=pp=>me.j.perms.includes('*')||me.j.perms.includes(pp);const P=window._P;
 if(!P('activities.import')){app.innerHTML='<h2>لا صلاحية</h2>';return}
 const regs=await api('/regions');const cats=await api('/categories');
 const regOpts=v=>regs.map(r=>`<option value="${r.id}" ${r.id===v?'selected':''}>${esc(r.name_ar)} (${esc(r.level)})</option>`).join('');
 const catOpts=v=>cats.map(c=>`<option value="${c.id}" ${c.id===v?'selected':''}>${esc(c.name_ar)}</option>`).join('');
 const BST={pending:'جاهز',invalid:'خطأ',unknown_geo:'قرية غير معروفة',unknown_cat:'قسم غير معروف',dup_exact:'مكرر مؤكد',dup_possible:'مكرر محتمل',imported:'مستورد',updated:'محدّث',skipped:'متخطى',failed:'فشل',excluded:'مستبعد'};
 app.innerHTML=`<h2>استيراد الأنشطة بالجملة</h2>${adminNav()}
 <div class="card"><b>1. الملف</b><br><button class="btn" id="tpl">⬇ تنزيل نموذج Excel</button>
 <div id="dz" style="border:2px dashed #888;border-radius:8px;padding:22px;text-align:center;margin:8px 0">اسحب ملف XLSX أو CSV هنا أو <input type="file" id="ifile" accept=".xlsx,.csv"></div>
 <p id="imsg" class="note"></p></div>
 <div id="iprev"></div><div id="irep"></div>
 <div class="card"><b>سجل عمليات الاستيراد</b><div id="ihist"></div></div>`;
 const dl=async(url,name)=>{const r=await fetch(url,{headers:{authorization:'Bearer '+tok()}});if(!r.ok){alert('تعذر التنزيل ('+r.status+')');return}const bb=await r.blob();const a=document.createElement('a');a.href=URL.createObjectURL(bb);a.download=name;a.click()};
 $('#tpl').onclick=()=>dl('/api/admin/import/template.xlsx','mahalla-import-template.xlsx');
 const dz=$('#dz');dz.ondragover=e=>{e.preventDefault()};dz.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files[0])readFile(e.dataTransfer.files[0])};
 $('#ifile').onchange=e=>{if(e.target.files[0])readFile(e.target.files[0])};
 async function readFile(f){$('#imsg').textContent='جاري رفع الملف ومعاينته… ('+f.name+' · '+Math.round(f.size/1024)+'KB)';
  const b64=await new Promise(ok=>{const fr=new FileReader();fr.onload=()=>ok(fr.result.split(',')[1]);fr.readAsDataURL(f)});
  const r=await aapi('/admin/import/preview',{method:'POST',body:{filename:f.name,content_base64:b64}});
  if(r.s!==200){$('#imsg').textContent='تعذر: '+(r.j&&r.j.error||r.s);return}
  $('#imsg').textContent='';
  showPreview(r.j)}
 async function showPreview(j){const d=await aapi('/admin/import/'+j.batch_id);if(d.s!==200)return;
  const rows=d.j.rows;
  $('#iprev').innerHTML=`<div class="card"><b>2. معاينة (${j.total} صف)</b><p class="note">جاهز: ${j.ready} · أخطاء: ${j.invalid} · قرى غير معروفة: ${j.unknown_geo} · أقسام غير معروفة: ${j.unknown_cat} · مكرر مؤكد: ${j.dup_exact} · مكرر محتمل: ${j.dup_possible}</p>
  <input id="isq" placeholder="بحث في المعاينة"> <label><input type="checkbox" id="iprob"> الصفوف التي تحتاج مراجعة فقط</label>
  <div style="overflow-x:auto"><table id="itab"><thead><tr><th>#</th><th>النشاط</th><th>القرية</th><th>القسم</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody></tbody></table></div>
  <p style="margin-top:10px"><b>صور الأنشطة (اختياري):</b> <span class="note">ملف ZIP - اسم كل صورة = رقم الصف في الملف أو اسم النشاط بالضبط</span><br><input type="file" id="izip" accept=".zip,application/zip"> <button class="btn" id="izup">رفع الصور</button> <span id="izmsg" class="note"></span></p>
  <button class="p" id="iexec">3. تنفيذ الاستيراد</button> <span id="iprog" class="note"></span></div>`;
  const tb=$('#itab tbody');
  const render=rows2=>{tb.innerHTML=rows2.map(r=>`<tr data-rid="${r.id}">
   <td>${r.row_num}</td>
   <td><input value="${esc(r.raw.activity_name||'')}" data-edit="activity_name" style="width:140px"><br><small class="note">${esc(r.raw.phone||'')}</small></td>
   <td>${r.region_id?esc((regs.find(x=>x.id===r.region_id)||{}).name_ar||''):`<select data-map="region"><option value="">— اختر —</option>${regOpts(0)}</select>`}</td>
   <td>${r.category_id?esc((cats.find(x=>x.id===r.category_id)||{}).name_ar||''):`<select data-map="category"><option value="">— اختر —</option>${catOpts(0)}</select>`}</td>
   <td><span class="badge">${BST[r.status]||r.status}</span>${r.error?`<br><small class="note">${esc(r.error)}</small>`:''}</td>
   <td><select data-dec><option value="new" ${r.decision==='new'?'selected':''}>استيراد جديد</option><option value="skip" ${(!r.decision||r.decision==='skip')?'selected':''}>تخطي</option>${r.match_business_id?`<option value="update" ${r.decision==='update'?'selected':''}>تحديث الموجود #${r.match_business_id}</option>`:''}<option value="exclude">استبعاد</option></select></td></tr>`).join('')};
  render(rows);
  $('#izup').onclick=async()=>{const f=$('#izip').files[0];if(!f)return;
   $('#izmsg').textContent='جاري رفع الصور وربطها… ('+Math.round(f.size/1024)+'KB)';
   const b64=await new Promise(ok=>{const fr=new FileReader();fr.onload=()=>ok(fr.result.split(',')[1]);fr.readAsDataURL(f)});
   const zr=await aapi('/admin/import/'+j.batch_id+'/images',{method:'POST',body:{content_base64:b64}});
   if(zr.s!==200){$('#izmsg').textContent='تعذر: '+(zr.j&&zr.j.error||zr.s);return}
   $('#izmsg').textContent='رُبطت '+zr.j.matched+' صورة'+(zr.j.unmatched.length?' · لم تُطابق: '+zr.j.unmatched.join('، '):'')+(zr.j.bad_type.length?' · ليست صورًا: '+zr.j.bad_type.join('، '):'')+(zr.j.too_big.length?' · كبيرة: '+zr.j.too_big.join('، '):'')+(zr.j.failed.length?' · فشل الرفع: '+zr.j.failed.join('، '):'');
   const d2=await aapi('/admin/import/'+j.batch_id);if(d2.s===200){rows.length=0;rows.push(...d2.j.rows);render(rows)}};
  const filt=()=>{const q=($('#isq').value||'').trim();const prob=$('#iprob').checked;
   render(rows.filter(r=>(!q||(r.raw.activity_name||'').includes(q))&&(!prob||!['pending','imported','updated'].includes(r.status))))};
  $('#isq').oninput=filt;$('#iprob').onchange=filt;
  $('#iexec').onclick=async()=>{if(!confirm('تنفيذ الاستيراد؟ الأنشطة الجديدة تدخل بانتظار المراجعة.'))return;
   const dec=[...tb.querySelectorAll('tr')].map(tr=>({row_id:+tr.dataset.rid,
    decision:tr.querySelector('[data-dec]').value,
    region_id:tr.querySelector('[data-map=region]')?+tr.querySelector('[data-map=region]').value||undefined:undefined,
    category_id:tr.querySelector('[data-map=category]')?+tr.querySelector('[data-map=category]').value||undefined:undefined,
    edits:{activity_name:tr.querySelector('[data-edit]').value}}));
   $('#iprog').textContent='جاري التنفيذ…';
   const r=await aapi('/admin/import/'+j.batch_id+'/execute',{method:'POST',body:{rows:dec}});
   if(r.s!==200){$('#iprog').textContent='تعذر ('+r.s+')';return}
   $('#iprog').textContent='';
   $('#irep').innerHTML=`<div class="card"><b>تقرير الاستيراد</b><p>✅ مستورد: ${r.j.imported} · 🔄 محدّث: ${r.j.updated} · ⏭ متخطى: ${r.j.skipped} · ❌ مرفوض/فاشل: ${r.j.rejected}</p><p class="note">كل الأنشطة المستوردة بانتظار المراجعة والاعتماد من لوحة المراجعة.</p><button class="btn" id="ierr">⬇ تنزيل تقرير الأخطاء CSV</button></div>`;
   $('#ierr').onclick=()=>dl('/api/admin/import/'+j.batch_id+'/errors.csv','import-errors.csv');
   loadHist()}}
 async function loadHist(){const h=await aapi('/admin/import');if(h.s!==200)return;
  $('#ihist').innerHTML=h.j.map(b=>`<div class="mitem"><b>#${b.id} ${esc(b.filename||'')}</b> <span class="badge">${b.status}</span><br><span class="note">${esc(String(b.created_at).slice(0,16).replace('T',' '))} · ${esc(b.user_email||'')} · إجمالي ${b.total} · مستورد ${b.imported} · محدّث ${b.updated} · متخطى ${b.skipped} · مرفوض ${b.rejected}</span><br>
   <button class="btn" data-herr="${b.id}">تقرير الأخطاء</button> ${P('activities.import.rollback')&&b.status==='done'?`<button data-hrb="${b.id}">↩ التراجع</button>`:''}</div>`).join('')||'<p class="note">لا عمليات سابقة</p>';
  document.querySelectorAll('[data-herr]').forEach(x=>x.onclick=()=>dl('/api/admin/import/'+x.dataset.herr+'/errors.csv','import-errors.csv'));
  document.querySelectorAll('[data-hrb]').forEach(x=>x.onclick=async()=>{if(!confirm('التراجع عن عملية الاستيراد #'+x.dataset.hrb+'؟ تُحذف الأنشطة التي أنشأتها وما زالت بانتظار المراجعة، وتُستعاد نسخ الأنشطة المحدّثة.'))return;
   const r=await aapi('/admin/import/'+x.dataset.hrb+'/rollback',{method:'POST',body:{}});
   alert(r.s===200?`تم التراجع: حُذف ${r.j.deleted}، استُعيد ${r.j.restored}، بقي ${r.j.kept} (معتمد أو مرتبط ببيانات)`:'تعذر ('+r.s+')');loadHist()})}
 loadHist()}
