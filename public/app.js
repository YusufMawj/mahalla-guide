const $=s=>document.querySelector(s),app=$('#app');
const ST={confirmed_official:'موثق من مصدر رسمي',reported_secondary:'وارد من مصدر ثانوي (قيد التحقق)',unverified:'غير موثق'};
const LV={local_unit:'وحدة محلية',village:'قرية',city:'مدينة',markaz:'مركز'};
const CATS=['التسوق والتجارة','المطاعم والأطعمة','الصحة والطب','الخدمات المهنية','الحرف والصيانة','التعليم','الخدمات العامة','العقارات والسيارات','المجتمع والحياة المحلية'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=p=>fetch('/api'+p).then(r=>r.json());
const badge=s=>`<span class="badge b-${esc(s)}">${esc(ST[s]||s)}</span>`;
if(localStorage.getItem('theme')==='dark')document.documentElement.dataset.theme='dark';
$('#theme').onclick=()=>{const d=document.documentElement;d.dataset.theme=d.dataset.theme==='dark'?'':'dark';localStorage.setItem('theme',d.dataset.theme||'light')};
function setSEO(t,d){document.title=t+' | دليل المحلة الكبرى';if(d)document.querySelector('meta[name=description]').content=d}
function bizCard(b){return `<div class="card"><h3>${esc(b.name_ar)}</h3><p class="note">${esc(b.address||'')}</p>${b.phone?`<a class="btn" href="tel:${esc(b.phone)}">اتصال</a>`:''}</div>`}
async function home(){setSEO('الرئيسية');
 const units=await api('/regions?level=local_unit');
 app.innerHTML=`<section class="hero"><h1>دليل المحلة الكبرى</h1><p>مدينة ومركز المحلة الكبرى – محافظة الغربية</p>
 <form class="search" id="sf" style="max-width:none"><input id="q" placeholder="ابحث: صيدلية، سباك، اسم قرية..." aria-label="بحث"><select id="vsel"><option value="">كل القرى والمناطق</option>${units.map(u=>`<option value="${u.id}">${esc(u.name_ar)}</option>`).join('')}</select><button class="p" type="submit">بحث</button></form></section>
 <h2>الأقسام الرئيسية</h2><div class="cats">${CATS.map(c=>`<a class="card" href="#/search/${encodeURIComponent(c)}">${c}</a>`).join('')}</div>
 <h2>الوحدات المحلية بمركز المحلة الكبرى</h2><div class="grid">${units.map(u=>`<a class="card" href="#/r/${u.id}"><h3>${esc(u.name_ar)}</h3>${badge(u.status)}</a>`).join('')}</div>
 <h2>أحدث الإضافات</h2><div id="latest" class="empty">جارٍ التحميل…</div>
 <h2>الخريطة التفاعلية</h2><div class="empty">الخريطة قيد الإنشاء. لن تُعرض حدود إدارية قبل توفر بيانات موثقة ومرخصة.</div>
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
async function add(){setSEO('أضف نشاطك');const vs=await api('/regions?level=village'),us=await api('/regions?level=local_unit');
 const pre=new URLSearchParams((location.hash.split('?')[1]||'')).get('region')||'';
 app.innerHTML=`<h2>أضف نشاطك التجاري</h2><p class="note">يُراجع طلبك من الإدارة قبل النشر، ولا يظهر مباشرة.</p>
 <form id="af"><input name="name_ar" placeholder="اسم النشاط" required maxlength="120"><select name="region_id" required><option value="">اختر القرية أو الوحدة</option>${[...us,...vs].map(v=>`<option value="${v.id}" ${String(v.id)===pre?'selected':''}>${esc(v.name_ar)}</option>`).join('')}</select><input name="address" placeholder="العنوان"><input name="phone" placeholder="رقم الهاتف" inputmode="tel"><button class="p">إرسال للمراجعة</button><p id="msg"></p></form>`;
 $('#af').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));f.region_id=+f.region_id;
  const r=await fetch('/api/submissions',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(f)});$('#msg').textContent=r.ok?'تم الإرسال، سيظهر بعد موافقة الإدارة.':'تعذر الإرسال، راجع البيانات.'}}
function about(){setSEO('عن الدليل');app.innerHTML=`<h2>عن الدليل</h2><p>دليل رقمي لمدينة ومركز المحلة الكبرى. نسجّل مصدر كل قرية وتاريخ التحقق منها، ونفصل بين البيانات الموثقة والمنقولة والتي تنتظر المراجعة. لا نعرض تقييمات أو أنشطة وهمية.</p>`}
function route(){const h=location.hash.slice(1)||'/';const[p]=h.split('?');const m=p.split('/');
 if(p==='/')home();else if(m[1]==='villages')villages();else if(m[1]==='r')region(+m[2]);else if(m[1]==='search')search(decodeURIComponent(m[2]||''));else if(m[1]==='add')add();else if(m[1]==='about')about();else home()}
addEventListener('hashchange',route);route();
