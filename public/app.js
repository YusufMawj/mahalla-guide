const $=s=>document.querySelector(s),app=$('#app');
const ST={confirmed_official:'موثق من مصدر رسمي',reported_secondary:'وارد من مصدر ثانوي (قيد التحقق)',unverified:'غير موثق'};
const LV={local_unit:'وحدة محلية',village:'قرية',city:'مدينة',markaz:'مركز',district:'حي',shiyakha:'شياخة',izba:'عزبة'};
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
async function villages(){setSEO('القرى');const vs=await api('/regions?level=village');
 app.innerHTML=`<h2>قرى مركز المحلة الكبرى (${vs.length})</h2><p class="note">كل قرية معها حالة التحقق من تبعيتها الإدارية.</p><div class="grid">${vs.map(v=>`<a class="card" href="#/r/${v.id}"><h3>${esc(v.name_ar)}</h3>${badge(v.status)}</a>`).join('')}</div>`}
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
async function add(){setSEO('أضف نشاطك');const vs=await api('/regions?level=village'),us=await api('/regions?level=local_unit'),cats=await api('/categories');
 const pre=new URLSearchParams((location.hash.split('?')[1]||'')).get('region')||'';
 app.innerHTML=`<h2>أضف نشاطك التجاري</h2><p class="note">يُراجع طلبك من الإدارة قبل النشر، ولا يظهر مباشرة.</p>
 <form id="af"><input name="name_ar" placeholder="اسم النشاط" required maxlength="120"><select name="region_id" required><option value="">اختر القرية أو الوحدة</option>${[...us,...vs].map(v=>`<option value="${v.id}" ${String(v.id)===pre?'selected':''}>${esc(v.name_ar)}</option>`).join('')}</select><select name="category_id"><option value="">القسم</option>${cats.map(c=>`<option value="${c.id}">${esc(c.name_ar)}</option>`).join('')}</select><input name="address" placeholder="العنوان"><textarea name="description" placeholder="وصف مختصر" maxlength="1000"></textarea><input name="phone" placeholder="رقم الهاتف" inputmode="tel"><button class="p">إرسال للمراجعة</button><p id="msg"></p></form>`;
 $('#af').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));f.region_id=+f.region_id;f.category_id=f.category_id?+f.category_id:undefined;
  const r=await fetch('/api/submissions',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(f)});$('#msg').textContent=r.ok?'تم الإرسال، سيظهر بعد موافقة الإدارة.':'تعذر الإرسال، راجع البيانات.'}}
function about(){setSEO('عن الدليل');app.innerHTML=`<h2>عن الدليل</h2><p>دليل رقمي لمدينة ومركز المحلة الكبرى. نسجّل مصدر كل قرية وتاريخ التحقق منها، ونفصل بين البيانات الموثقة والمنقولة والتي تنتظر المراجعة. لا نعرض تقييمات أو أنشطة وهمية.</p>`}

async function bizPage(id){const b=await api('/businesses/'+id);if(b.error){app.innerHTML='<div class="empty">النشاط غير موجود أو لم يُنشر بعد</div>';return}
 setSEO(b.name_ar,b.description||('نشاط في '+b.region_name));const OP={open:'يعمل',temporarily_closed:'مغلق مؤقتًا',closed:'مغلق نهائيًا'};
 const ld={'@context':'https://schema.org','@type':'LocalBusiness',name:b.name_ar,address:{'@type':'PostalAddress',streetAddress:b.address||'',addressLocality:b.region_name,addressCountry:'EG'},telephone:b.phone||undefined};
 app.innerHTML=`<h1>${esc(b.name_ar)} ${b.verified?'<span class="badge b-confirmed_official">نشاط موثق</span>':''}</h1><p>${esc(b.category_name||'')} · <a href="#/r/${b.region_id}">${esc(b.region_name)}</a> · ${OP[b.operating]}</p>
 <p>${esc(b.description||'')}</p><p>${esc(b.address||'')}</p><p>${b.hours?'ساعات العمل: '+esc(b.hours):''}</p>
 <p>${b.phone?`<a class="btn" href="tel:${esc(b.phone)}">اتصال</a> `:''}${b.whatsapp?`<a class="btn" href="https://wa.me/${esc(String(b.whatsapp).replace(/\D/g,''))}" rel="noopener">واتساب</a> `:''}${b.lat!=null?`<a class="btn" href="https://www.openstreetmap.org/?mlat=${+b.lat}&mlon=${+b.lon}#map=17/${+b.lat}/${+b.lon}" rel="noopener" target="_blank">الاتجاهات</a>`:''}</p>
 <p class="note">آخر تحديث: ${esc(String(b.updated_at).slice(0,10))} · مصدر البيانات: ${esc(b.data_origin)}</p>`;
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
 if(p==='/')home();else if(m[1]==='villages')villages();else if(m[1]==='r')region(+m[2]);else if(m[1]==='search')search(decodeURIComponent(m[2]||''));else if(m[1]==='add')add();else if(m[1]==='about')about();else if(m[1]==='b')bizPage(+m[2]);else if(m[1]==='cat')cat(+m[2]);else if(m[1]==='map')mapPage();else if(m[1]==='admin'&&m[2]==='audit')audit();else if(m[1]==='admin'&&m[2]==='geo')geoPage();else if(m[1]==='admin'&&m[2]==='users')usersPage();else if(m[1]==='admin')admin();else home()}
addEventListener('hashchange',route);route();
let sgT;document.addEventListener('input',e=>{if(e.target.id!=='q')return;clearTimeout(sgT);const q=e.target.value.trim();if(q.length<2)return;sgT=setTimeout(async()=>{try{const s=await api('/search/suggest?q='+encodeURIComponent(q));$('#sugg').innerHTML=s.map(x=>`<option value="${esc(x.name_ar)}">`).join('')}catch{}},250)});

function adminNav(){const P=window._P||(x=>false);return `<p class="adminnav">${P('geo.view')?'<a class="btn" href="#/admin/geo">المناطق والقرى</a>':''} ${P('users.view')?'<a class="btn" href="#/admin/users">المشرفون والصلاحيات</a>':''} ${P('reports.audit')?'<a class="btn" href="#/admin/audit">سجل التدقيق</a>':''}</p>`}

function permBoxes(sel,cat,checked){const el=document.querySelector(sel);el.innerHTML=cat.map(c=>`<label style="display:inline-block;min-width:45%;font-size:13px"><input type="checkbox" value="${c.key}" ${checked&&checked.includes(c.key)?'checked':''}> ${esc(c.label_ar)}</label>`).join('');return el}
const boxVals=el=>[...el.querySelectorAll('input[type=checkbox]:checked')].map(i=>i.value);

async function geoPage(){setSEO('إدارة المناطق');const me=await aapi('/admin/me');if(me.s!==200)return admin();window._P=pp=>me.j.perms.includes('*')||me.j.perms.includes(pp);const P=window._P;
 if(!P('geo.view')){app.innerHTML='<h2>لا صلاحية</h2>';return}
 const regions=await api('/regions');
 const lvOpts=[['city','مدينة'],['district','حي'],['shiyakha','شياخة'],['local_unit','وحدة محلية'],['village','قرية'],['izba','عزبة']];
 const parentLevels=['markaz','city','district','shiyakha','local_unit','village'];
 app.innerHTML=`<h2>إدارة المدن والأحياء والقرى</h2>${adminNav()}
 <input id="gq" placeholder="بحث بالاسم"><div id="glist"></div>
 ${P('geo.add_village')||P('geo.add_city')||P('geo.manage_districts')?`<h3>إضافة منطقة</h3><form id="gf" style="display:grid;gap:8px;grid-template-columns:1fr 1fr"><select name="level">${lvOpts.map(o=>`<option value="${o[0]}" ${o[0]==='village'?'selected':''}>${o[1]}</option>`).join('')}</select><select name="parent_id">${regions.filter(r=>parentLevels.includes(r.level)).map(r=>`<option value="${r.id}">${esc(r.name_ar)} (${esc(LV[r.level]||r.level)})</option>`).join('')}</select><input name="name_ar" placeholder="الاسم بالعربية" required><select name="status"><option value="unverified">غير موثق</option><option value="reported_secondary">مصدر ثانوي</option><option value="confirmed_official">موثق رسمي</option></select><input name="lat" placeholder="خط العرض (اختياري)"><input name="lon" placeholder="خط الطول (اختياري)"><button class="p">إضافة</button></form><p id="gmsg"></p>`:''}
 ${P('content.import')?`<h3>استيراد CSV</h3><p class="note">الصيغة: parent_id,level,name_ar,status — سطر واحد لكل منطقة</p><form id="imp"><textarea name="csv" rows="4" style="width:100%" placeholder="57,village,مثال,unverified"></textarea><button class="p">استيراد</button><p id="imsg"></p></form>`:''}
 ${P('content.export')?`<p><button class="btn" id="gexp">تصدير الأنشطة CSV</button></p>`:''}`;
 const render=list=>{$('#glist').innerHTML='<div class="grid">'+list.map(r=>`<div class="card"><b>${esc(r.name_ar)}</b> <span class="badge">${esc(LV[r.level]||r.level)}</span><br><span class="note">#${r.id} · ${esc(r.status)}</span><br><button data-del="${r.id}" type="button">حذف</button></div>`).join('')+'</div>';
  document.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{if(!confirm('تأكيد حذف المنطقة؟'))return;const r=await aapi('/admin/regions/'+b.dataset.del,{method:'DELETE',body:{confirm:'YES'}});if(r.s!==200)alert(r.j&&r.j.error==='has children or businesses'?'لا يمكن الحذف: لها توابع أو أنشطة مسجلة':'تعذر الحذف ('+r.s+')');geoPage()})};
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
