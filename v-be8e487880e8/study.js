(async function loadStudy(){
'use strict';
const $=v=>document.querySelector(v), out=$('#screen');
const D=window.examData,Q=D.questions;
const names=['Tanımlar ve teşkilat','Disiplin ve emir','Müracaat, şikâyet ve kıyafet','Önceki soru bankası','Hızlı tekrar'];
const formats={O:'Açık uçlu',D:'Doğru / yanlış',B:'Boşluk doldurma',C:'Çoktan seçmeli',P:'Öncüllü',S:'Senaryo'}, confidence=['Tahmin ettim','Tereddüt ettim','Eminim'];
const nav={home:'Bugün',book:'Defter',practice:'Sorular',history:'Sonuçlarım',library:'Envanter',settings:'Kayıtlar'};
let st,pending=false,page='home',timer,working,answer='',conf=-1;
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
function say(s){
 clearTimeout(timer);
 const toast=$('#toast');
 toast.textContent=s;toast.style.display='block';
 timer=setTimeout(()=>toast.style.display='none',5000);
}
const act=(method,v={})=>window.examCall(method,v);
const btn=(title,command,c='',attrs='')=>`<button type="button" class="${c}" data-do="${esc(JSON.stringify(Array.isArray(command)?command:[command]))}" ${attrs}>${esc(title)}</button>`;
const material=(path,title,cls='')=>`<a class="link ${cls}" href="./materials/${path}" ${path.endsWith('.pdf')?'target="_blank" rel="noopener"':''}>${esc(title)}${path.endsWith('.pdf')?' ↗':''}</a>`;
const track=(n,m)=>`<div class="track" aria-hidden="true"><b style="width:${m?100*n/m:0}%"></b></div>`;
const ref=q=>(/^\d/.test(q.ref)?'m. ':'')+q.ref+' · PDF s. '+(q.pages||[q.page]).join(', ');
const textDay=t=>new Date(t).toLocaleDateString('tr-TR',{day:'numeric',month:'long'});
const latest=()=>Object.fromEntries(st.history.filter(a=>!a.archived).map(a=>[a.qid,a]));
const due=()=>Object.values(latest()).filter(a=>a.due<=st.now).sort((a,b)=>a.due.localeCompare(b.due)).map(a=>a.qid);
const run=r=>st.runs.find(x=>x.id==r), done=r=>st.history.filter(x=>x.run==r);
const safeKey=k=>typeof k==='string'&&keys().includes(k);
function render(t,html,reset=true){
 page=t;
 clearTimeout(timer);$('#toast').style.display='none';
 const active=page==='study'?'practice':page==='review'?'history':page;
 statusText('');
 document.title=nav[active]+' | Sınav';
 $('nav').innerHTML=Object.entries(nav).map(([key,label])=>btn(label,['go',key],active===key?'on':'',active===key?'aria-current="page"':'')).join('');
 out.dataset.page=t;
 out.innerHTML=html;
 if(reset){scrollTo(0,0);out.focus({preventScroll:true})}
}
function handleError(error){
 pending=false;
 const msg=error?.message||'İşlem tamamlanamadı. Yeniden dene.';
 statusText(msg);say(msg);
}
async function go(where='home'){
 if(pending)return;
 await window.examBeforeLeave();
 st=await act('state');
 await ({home,book:()=>readPart(),practice,library,history:results,settings})[where]();
}
function backup(){return act('backup')}
function restore(){return act('restore')}
function settings(){
 render('settings',`<div class="eyebrow">Sınav</div>
 <h1>Çalışma kayıtları</h1>
 <div class="two gap">
  <section class="panel"><h2>Kaldığın yerden devam et</h2>
   <p>Başka bir cihazda devam etmek için aynı Google hesabını kullan. Cihaz değiştirmeden önce üstteki eşitleme durumunu kontrol et.</p>
   <p>Misafir çalışmaları bu tarayıcıda kalır. Ortak bilgisayarda işin bitince hesabından çık.</p>
   <div class="top">${btn('Çalışma ekranına dön','go','primary')}</div>
  </section>
  <section class="panel"><h2>Masaüstünden aktar</h2>
   <p>Bilgisayarında oluşturduğun Sınav ilerleme dosyasını (.json) seç. Burada aldığın yedeği de aynı yolla geri yükleyebilirsin.</p>
   <p class="muted">Yedek, çalışma geçmişini, kişisel notlarını ve varsa boş tabloya yazdığın yanıtları içerir. Yalnızca kendi cihazında sakla.</p>
   <div class="flex top">${btn('İlerleme dosyasını seç','restore','primary')}${btn('Yedek indir','backup')}</div>
  </section>
 </div>`)
}
function resources(){
 return `<section class="resources"><div class="spread gap"><h2>Ders dosyaları</h2>${material('notebook.html','Yazdırılabilir defter','plain')}</div>
 <div class="flex">${[['notes','Ana çalışma notu'],['review','Hızlı tekrar föyü'],['questions','Soru bankası'],['critical','Kritik bilgiler'],['sessions','Açıklamalı oturumlar']].map(([p,t])=>material(p+'.pdf',t)).join('')}</div></section>`
}
const steps=['Genel okuma','Bilgi çıkarma','Sınıflandırma','Aktif hatırlama','Test çözme','Hata analizi','Aralıklı tekrar'];
const guide=()=>D.guide, parts=()=>guide().parts, tables=()=>guide().tables;
const keys=()=>parts().map((p,i)=>'p'+i).concat(tables().slice(1).map((_,i)=>'t'+(i+1)));
const completed=k=>!!st.notebook[k]?.complete, prepDone=()=>keys().every(completed);
const keyIndex=k=>Number(k.slice(1));
const secName=k=>k.startsWith('p')?parts()[keyIndex(k)].slice(0,2).join(' · '):tables()[keyIndex(k)].name;
const nextSec=()=>keys().find(k=>!completed(k));
const bookStage=k=>k.startsWith('p')||k==='t1'?2:3;
function stageSection(n){
 const sections=keys().filter(k=>bookStage(k)===n);
 if(sections.includes(st.bookmark)&&!completed(st.bookmark))return st.bookmark;
 return sections.find(k=>!completed(k))||sections[0];
}
function lastSec(){return safeKey(st.bookmark)&&!completed(st.bookmark)?st.bookmark:nextSec()||'p0'}
const recalled=()=>st.runs.some(r=>!r.archived&&r.finish&&r.items.every(id=>Q[id].kind==='O')&&done(r.id).some(a=>a.answer.trim()&&a.grade!=='pending'));
function phase(){
 if(!prepDone())return bookStage(nextSec());
 if(!recalled())return 4;
 if(!st.runs.some(r=>r.finish&&!r.archived&&r.items.some(id=>Q[id].kind!=='O')))return 5;
 return due().length?7:6
}
async function openStage(n){
 if(pending)return;
 await window.examBeforeLeave();
 st=await act('state');
 switch(n){
  case 2:case 3:return readPart(stageSection(n),false);
  case 4:return recallIntro();
  case 5:return practice(true);
  case 6:return results(true);
  case 7:return reviewPlan();
 }
}
function stageNav(n){
 const rail=steps.map((s,i)=>{
  if(i===0)return `<li class="reading"><a href="./materials/law.pdf" target="_blank" rel="noopener" title="211 sayılı Kanun’un tam metnini aç" aria-label="1. Genel okuma, kanunun tam metnini yeni sekmede aç (PDF)"><span>1.</span> <b>${s}</b></a></li>`;
  const step=i+1;
  return `<li><button type="button" data-stage="${step}" ${step===n?'aria-current="step"':''}><span>${step}.</span> <b>${s}</b></button></li>`;
 }).join('');
 return `<ol class="rail" aria-label="Yedi aşamalı çalışma planı">${rail}</ol>`;
}
function courseHead(n){
 return `<div class="spread heading"><div><div class="eyebrow">Konu 12 &nbsp; / &nbsp; 211 sayılı Kanun</div><h1>İç Hizmet Kanunu</h1></div>${material('law.pdf','Kanun metni')}</div>${stageNav(n)}`
}
const tableLinks=()=>material('numbers.html','Sayılar ve süreler','primary')+material('blank.html','Boş tablo');
function home(){
 const n=phase(),key=lastSec(),ns=parts().filter((a,i)=>completed('p'+i)).length,nt=tables().slice(1).filter((a,i)=>completed('t'+(i+1))).length;
 const early=st.runs.find(r=>r.archived),open=st.runs.find(r=>!r.archived&&!r.finish),reviewCount=due().length;
 const action=n<4?btn(st.bookmark?'Çalışmaya devam et   →':'Madde özetlerini aç   →',['readPart',key],'gold'):
  open?btn('Devam et',['resume',open.id],'gold'):n===4?btn('Hatırlama çalışmasını incele',['go','practice'],'gold'):n===5?btn('Soru türlerini gör',['go','practice'],'gold'):n===7?btn('Tekrarı başlat','review','gold'):btn('Sonuçlarımı incele',['go','history'],'gold');
 const caption=n<4?(key[0]==='p'?parts()[keyIndex(key)][2]:tables()[keyIndex(key)].hint):open?'Kaydettiğin yanıtları oturumu bitirmeden önce gözden geçirebilirsin.':n===4?'Kısa yanıtlarla, seçeneklere bakmadan hatırlamayı dene.':n===5?'Açık uçlu çalışmadan sonra farklı soru türleriyle devam edebilirsin.':n===7?reviewCount+' sorunun tekrarı geldi. İlk turda en fazla 12 soru var.':'Son yanıtlarını beklenen cevaplarla ve kaynak maddelerle karşılaştır.';
 render('home',courseHead(n)+`<div class="split dashboard">
 <section class="hero"><div class="eyebrow">${n}. aşama &nbsp; / &nbsp; ${steps[n-1]}</div>
 <h2>${n<4?esc(secName(key)):open?esc(open.name):n===4?'Kendi sözlerinle hatırla':n===5?'Soru türünü seç':n===6?'Cevaplarını incele':'Tekrara dön'}</h2>
 <p>${esc(caption)}</p><div class="row">${action}</div></section>
 <section class="panel progress"><h3>Çalışma kaydın</h3>
 <div class="spread top"><b>Madde özetleri</b><b>${ns} / ${parts().length}</b></div>${track(ns,parts().length)}
 <div class="spread"><b>Bilgi tabloları</b><b>${nt} / ${tables().length-1}</b></div>${track(nt,tables().length-1)}
 <div class="muted">İlerleme, “Çalıştım” diye işaretlediğin bölümlerden hesaplanır.</div></section></div>
 ${n<4&&open?`<div class="flex top">${btn('Yarım kalan oturuma dön',['resume',open.id])}<span class="muted">${esc(open.name)} · ${countRun(open.id)} / ${open.items.length} yanıt</span></div>`:''}
 <div class="spread gap"><h2>Çalışma defteri</h2><div class="flex">${tableLinks()}</div></div>
 <div class="gridbook">${tables().map((t,i)=>{
 const k=i?'t'+i:parts().map((p,j)=>'p'+j).find(v=>!completed(v))||'p0';
 const checked=i?completed(k):ns===parts().length;
 return `<button class="entry ${checked?'read':''}" data-section="${k}"><span>${checked?'✓':String(i+1).padStart(2,'0')}</span><b>${esc(t.name)}</b><small>${i?t.rows.length+' kayıt':parts().length+' konu'}</small></button>`
 }).join('')}</div>
 ${resources()}
 ${early?`<div class="panel top spread"><div><b>Hazırlık öncesi deneme</b><p class="muted">İlk deneme arşivde. Başarı oranına ve tekrar takvimine katılmıyor.</p></div>${btn('Arşive bak',['summary',early.id],'plain')}</div>`:''}
 <p class="muted top">Masaüstünde çalışmaya başladın mı? ${btn('Kaydını içe aktar',['go','settings'],'plain')}</p>`)
}
let activeSec='',memoQueue=Promise.resolve();
function updateMemo(v){
 const k=activeSec;
 st.notebook[k]={...st.notebook[k],note:v};
 statusText('Not kaydediliyor…');
 const job=memoQueue.catch(()=>{}).then(()=>act('note',{section:k,note:v}));
 memoQueue=job;job.then(()=>{if(memoQueue===job&&page==='book')statusText('Kişisel notun kaydedildi.')},()=>say('Not kaydedilemedi. Metni kontrol et.'))
}
async function readPart(k=lastSec(),remember=true){
 if(pending||!keys().includes(k))return;
 if(page==='book')await memoQueue;
 if(remember&&k!==st.bookmark){
  pending=true;await act('bookmark',{section:k});pending=false;st.bookmark=k;
 }
 activeSec=k;
 let summary=k[0]==='p',i=keyIndex(k),ti=summary?0:i;
 let table=tables()[ti],part=parts()[i],idx=keys().indexOf(k),prev=keys()[idx-1],nxt=keys()[idx+1];
 render('book',stageNav(bookStage(k))+`<div class="spread bookHead"><div class="row">${btn('← Bugün','go','plain')}<span class="eyebrow">Defter &nbsp; / &nbsp; ${ti+1} · 11</span></div><div class="flex">${tableLinks()}${material('law.pdf','Kanun metni')}</div></div>
 <div class="flex gap selectors"><select aria-label="Çalışma başlığı" id="section" >${opts(tables().map((t,j)=>[j?'t'+j:'p0',(j+1)+'. '+t.name]))}</select>
 ${summary?`<select id="part" aria-label="Konu" >${opts(parts().map((p,j)=>['p'+j,(completed('p'+j)?'✓ ':'')+p[0]+' · '+p[1]]))}</select>`:`<select id="focusPart"  aria-label="Konu filtresi">${opts([['','Kanunun tamamı'],...parts().map((p,j)=>[j,p[0]+' · '+p[1]]).filter(([j])=>table.rows.some(r=>r[4]===j))])}</select>`}</div>
 <article class="panel book"><div class="spread"><div class="eyebrow">${summary?'Konu '+(i+1)+' / '+parts().length+' &nbsp; · &nbsp; '+esc(part[0]):ti===1?'Bilgi çıkarma':'Sınıflandırma'}</div><span class="tag">${completed(k)?'Çalışıldı ✓':'Puansız çalışma'}</span></div>
 <h1>${esc(summary?part[1]:table.name)}</h1><p class="lead">${esc(summary?part[2]:table.hint)}</p>
 ${summary?'':`<div class="flex top"><input id="word"  type="search" placeholder="Bu tabloda ara…" aria-label="Tabloda ara"><span class="muted" id="resultCount"></span></div>`}
 <div id="content"></div>
 ${summary?topicRows(i):''}
 <div class="hint"><label for="own"><b>Kendi notum</b> &nbsp; <span class="muted">İsteğe bağlı</span></label><textarea id="own" maxlength="5000" rows="3" placeholder="Kendi cümlelerinle bir ayrım veya tekrar bakmak istediğin bir madde…" >${esc(st.notebook[k]?.note||'')}</textarea></div>
 <div class="spread"><div class="flex">${prev?btn('← Önceki',['readPart',prev]):''}${nxt?btn('Sonraki →',['readPart',nxt]):btn('Defteri kapat','go')}</div>
 ${btn(completed(k)?'Çalışıldı işaretini kaldır':summary?'Bu konuyu çalıştım ✓':'Bu tabloyu çalıştım ✓','toggleRead','primary','id="checkRead"')}</div>
 <p class="muted top" id="readHelp">İleri ve geri düğmeleri yalnızca sayfa değiştirir.</p></article>`);
 $('#section').value=ti?k:'p0';
 if(summary)$('#part').value=k;
 filterBook();
}
function topicRows(i){
 let sections=tables().slice(1).map(t=>{
  let rows=t.rows.filter(r=>r[4]===i);
  if(!rows.length)return '';
  return `<details class="note"><summary>${esc(t.name)} &nbsp; <small>${rows.length}</small></summary>${rows.map(r=>`<div class="chapter"><div class="ref">${esc(r[0])}<small>PDF s. ${esc(r[1])}</small></div><div><b>${esc(r[2])}</b><p>${esc(r[3])}</p></div></div>`).join('')}</details>`
 }).join('');
 return '<h3 class="gap">Bu konuya ait tablolar</h3><p class="muted">Başlığa tıklayarak yalnız bu maddelerin ayrıntılarına bakabilirsin. Bu işlem genel tabloyu tamamlandı olarak işaretlemez.</p>'+sections
}
function filterBook(){
 const summary=activeSec[0]==='p',n=keyIndex(activeSec),tbl=tables()[summary?0:n];
 const group=summary?String(n):$('#focusPart').value,q=summary?'':$('#word').value.trim().toLocaleLowerCase('tr');
 let rows=tbl.rows.filter(r=>(group===''||r[4]==group)&&r.slice(0,4).join(' ').toLocaleLowerCase('tr').includes(q));
 const cite=r=>(/^\d/.test(r[0])&&!r[0].includes(' s. Kanun')?'m. ':'')+esc(r[0]);
 if(summary){
 $('#content').innerHTML=rows.map(r=>`<section class="chapter"><div class="ref">${cite(r)}<small>PDF s. ${esc(r[1])}</small></div><div><h3>${esc(r[2])}</h3><p>${esc(r[3])}</p></div></section>`).join('');
 }else{
 $('#resultCount').textContent=rows.length+' / '+tbl.rows.length+' kayıt';
 $('#content').innerHTML=rows.length?`<table class="studytable"><thead><tr><th>Kaynak</th><th>${n===3?'Sayı veya sınır':n===4?'Süre veya an':n===10?'Doğru ifade':'Başlık'}</th><th>${n===10?'Yanıltıcı değişiklik ve gerekçesi':'Kapsam ve açıklama'}</th></tr></thead><tbody>${rows.map(r=>`<tr><td class="ref">${cite(r)}<small>PDF s. ${esc(r[1])}</small></td><td><b>${esc(r[2])}</b></td><td>${esc(r[3])}</td></tr>`).join('')}</tbody></table>`:'<p class="hint">Eşleşme yok. Konuyu veya arama terimini değiştir.</p>';
 const headers=$('#content thead tr');
 if(headers)for(const row of document.querySelectorAll('#content tbody tr')){
  for(const j of [1,2])row.cells[j].dataset.label=headers.cells[j].textContent;
 }
 $('#checkRead').disabled=rows.length!==tbl.rows.length&&!completed(activeSec);
 $('#readHelp').textContent=$('#checkRead').disabled?'Tablonun tümünü işaretlemek için filtreleri kaldır.':'İleri ve geri düğmeleri yalnızca sayfa değiştirir.';
 }
}
async function toggleRead(){
 if(pending)return;
 pending=true;
 const k=activeSec,yes=!completed(k);
 await memoQueue;
 st=await act('studied',{section:k,complete:yes});pending=false;
 if(yes){
   let nxt=nextSec();
   if(nxt){await readPart(nxt);say('Çalışma kaydın güncellendi. Sonraki açık bölümdesin.')}
   else{home();say('Defterdeki tüm bölümleri işaretledin. Hazır olduğunda aktif hatırlamaya geçebilirsin.')}
 }else{await readPart(k);say('İşaret kaldırıldı. Notların korundu.')}
}
function archiveView(r,a){
 render('history',`<div class="spread"><div><div class="eyebrow">Arşiv &nbsp; / &nbsp; ${textDay(r.start)}</div><h1>Hazırlık öncesi deneme</h1></div>${btn('Deftere dön',['go','book'],'primary')}</div>
 <div class="panel"><p>Bu denemeyi ilk okumadan sonra, not ve tablo çalışmasından önce çözdün. Cevaplar ve eski açıklamalar burada korunuyor. Başarı, eksik listesi ve tekrar hesapları bu denemeyi dışarıda tutuyor.</p>
 <div class="top">${a.map(detail).join('')}</div>${st.comments.find(c=>c.run===r.id)?.note?'<p class="hint">'+esc(st.comments.find(c=>c.run===r.id).note)+'</p>':''}</div>`)
}
function practiceIntro(){
 if(!prepDone()){
  render('practice',courseHead(phase())+`<div class="panel"><h2>Önce notlar ve tablolar</h2><p>Genel okuma bölümünden kanunun tamamına ulaşabilirsin. Kısa notlar, kritik bilgiler ve karşılaştırma tablolarından sonra açık uçlu hatırlama çalışması gelecek. Şu an senden cevap beklenmiyor.</p><div class="top">${btn('Deftere dön',['go','book'],'primary')}</div></div><details class="panel"><summary>Soru bankasına ve kitapçıklara erken erişim</summary><p class="muted">Buradan açılan oturumlar değerlendirilir. Çalışma defterindeki işaretlerin değişmez.</p><div class="flex top">${btn('Soru bankasını göster',['practice',true])}${material('sessions.pdf','Açıklamalı oturumlar')}${material('critical.pdf','Kritik bilgiler')}</div></details>`);
  return true
 }
 if(!recalled()){recallIntro();return true}
 return false
}
const recallIds=()=>Object.values(Q).filter(q=>q.kind==='O'&&q.unit<3).map(q=>q.id);
function recallIntro(){
  const ids=recallIds();
  const open=st.runs.find(r=>!r.archived&&!r.finish&&r.items.join()===ids.join());
  render('practice',courseHead(4)+`<div class="panel"><h2>Aktif hatırlama</h2><p>Seçenekler olmadan, kendi cümlelerinle hatırla. İlk grup m. 1–34/A kapsamındaki kısa cevaplardan oluşur. İlk okumadan sonraki deneme burada sayılmaz.</p>
  <div class="flex gap">${open?btn('Kaldığım yerden sürdür',['resume',open.id],'primary'):btn('Açık uçlu çalışmayı başlat','recallStart','primary')}${btn('Deftere dön',['go','book'])}</div><p class="muted">${ids.length} soru · Hazır olduğunda başlat.</p></div>`);
}
function recallStart(){return start('Aktif hatırlama · m. 1–34/A',recallIds())}

function shuffle(xs){let a=xs.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
async function start(name,items){
 if(pending)return;if(!items.length)return say('Bu seçime uygun soru yok.');
 let same=st.runs.find(r=>!r.finish&&r.name===name&&r.items.join()==items.join());
 if(same)return resume(same.id);
 pending=true;st=await act('new',{name,items});pending=false;resume(st.runs[0].id);
}
function pack(i){
 let name='Pilot · Oturum 0'+(i+1),prior=st.runs.find(r=>!r.finish&&r.name===name);
 if(prior)return resume(prior.id);
 let tried=latest(),rem=D.packs[i].filter(id=>!tried[id]);
 start(name,rem.length?rem:D.packs[i])
}
async function review(){st=await act('state');let ids=due();if(ids.length)return start('Zamanı gelenler',ids.slice(0,12));reviewPlan()}
let pos=0,difficulty='',saving=Promise.resolve(),editing=false,inReview=false;
function statusText(txt){$('#status').textContent=txt}
function filled(i){return st.drafts.filter(x=>x.run===i)}
function countRun(i){return done(i).length+filled(i).filter(x=>x.confidence>=0||!x.answer).length}
function at(j){return st.drafts.find(x=>x.run===working.id&&x.position===j)}
function missing(j){return !at(j)||!!at(j).answer&&at(j).confidence<0}
function resume(i){
 if(pending)return;
 working=run(i);if(working.finish)return summary(i);
 let j=working.items.findIndex((k,n)=>n>=done(i).length&&missing(n));
 if(j<0)return finishScreen();
 showSlot(j);
}
function current(){return Q[working.items[pos]]}
function showSlot(j){
 if(pending)return;
 pos=j;let d=at(j);answer=d?.answer||'';conf=d?.confidence??-1;difficulty=d?.feedback||'';
 inReview=false;editing=true;question()
}
function saveDraft(){
 let rec={run:working.id,position:pos,qid:working.items[pos],answer,confidence:answer.trim()?conf:-1,feedback:difficulty};
 let old=at(pos);if(old)Object.assign(old,rec);else st.drafts.push(rec);
 let task=saving.catch(()=>{}).then(()=>act('draft',rec));saving=task;
 task.then(()=>{if(saving===task&&page==='study')statusText('Taslak kaydedildi.')},()=>say('Kayıt başarısız. Bu soruyu tekrar kaydet.'));
 return task;
}
function typeAnswer(v){answer=v;if(!v.trim()){conf=-1;document.querySelectorAll('.side .chosen').forEach(el=>el.classList.remove('chosen'))}saveDraft();let b=$('#nextBtn');if(b)b.disabled=(!answer.trim()||conf<0)}
function pick(i){if(!pending){answer=current().opts[i];saveDraft();question(false)}}
function choose(i){if(!pending){conf=i;if(answer.trim())saveDraft();question(false)}}
const fb=['Kolay','Uygun','Zor','Belirsiz'];
function flag(i){difficulty=difficulty===fb[i]?'':fb[i];if(answer.trim()||at(pos))saveDraft();question(false)}
function backSlot(){if(pos>done(working.id).length)showSlot(pos-1)}
async function step(blank=false){
 if(pending)return;
 if(!blank&&(!answer.trim()||conf<0))return say('Cevabı yaz ve eminliğini seç.');
 if(blank){answer='';conf=-1}
 pending=true;await saveDraft();pending=false;
 if(pos+1>=working.items.length||!working.items.some((_,j)=>j>=done(working.id).length&&missing(j)))return finishScreen();
 showSlot(pos+1)
}
function question(reset=true){
 const q=current(),self=['O','B'].includes(q.kind),N=working.items.length;
 let choices=self?`<label for="short" class="muted">Cevabını yaz. Oturum sonunda cevabını kanundaki ifadeyle karşılaştırabilirsin.</label><textarea id="short" rows="4" maxlength="1950"  placeholder="${q.kind==='B'?'Boşluğa gelecek ifade…':'Kendi cümlelerinle yaz…'}">${esc(answer)}</textarea>`:q.opts.map((o,i)=>`<button class="option ${o===answer?'chosen':''}" data-choice="${i}" aria-pressed="${o===answer}"><b class="letter">${'ABCDE'[i]}</b><span>${esc(o)}</span></button>`).join('');
 let right=`<h3>Ne kadar eminsin?</h3><small>Puanlamayı oturum sonunda yapacağız.</small>${confidence.map((v,i)=>btn(v,['choose',i],conf===i?'chosen':'')).join('')}<div class="rule"></div>${btn(pos+1===N?'Yanıtları gözden geçir':'Kaydet ve ilerle   →','step','primary','id="nextBtn" '+(conf<0||!answer.trim()?'disabled':''))}${btn('Boş bırak',['step',true],'plain')}`;
 render('study',`<div class="spread"><div class="row">${btn('← Ara ver',['go','home'],'plain')}<b>${esc(working.name)}</b></div><span class="tabnums">${pos+1} / ${N}</span></div>${track(pos+1,N)}
 <div class="duo"><section class="panel paper"><div class="spread"><span class="tag">${formats[q.kind]}</span><small>${q.id}</small></div><div class="stem">${esc(q.prompt)}</div>${choices}
 <div class="rule"></div><div class="flex"><span class="muted">Soru nasıldı? · İsteğe bağlı</span>${fb.map((v,i)=>btn(v,['flag',i],difficulty===v?'chosen':'plain')).join('')}</div>
 <div class="spread top">${btn('← Önceki','backSlot','',pos<=done(working.id).length?'disabled':'')}${btn('Yanıt listesi','finishScreen','plain')}</div></section><aside class="panel side">${right}</aside></div>`,reset);
}
function finishScreen(err=''){
 inReview=true;editing=false;
 let rows=working.items.map((key,j)=>({q:Q[key],d:at(j),j})).slice(done(working.id).length);
 let n=rows.filter(({j})=>missing(j)).length,blank=rows.filter(({d})=>d&&!d.answer.trim()).length;
 let written=rows.filter(({q,d})=>d?.answer.trim()&&['O','B'].includes(q.kind)).length;
 let note=written?`Bu oturumda ${written} yazılı yanıt var. Cevap anahtarıyla eşleşmeyenleri sonuç ekranında inceleyebilirsin.`:'Yanıtların bu cihazda cevap anahtarıyla karşılaştırılacak.';
 render('study',`<div class="spread"><div><span class="eyebrow">${esc(working.name)}</span><h1>Yanıtlarını gözden geçir</h1></div>${btn('Ara ver','go')}</div>
 <div class="duo"><div class="panel"><p class="muted">Teslimden önce istediğin soruya dönebilirsin.</p>${rows.map(({q,d,j})=>`<div class="rowlist spread"><div style="min-width:0"><b>${j+1}. ${formats[q.kind]}</b> &nbsp; <span class="muted">${missing(j)?'Tamamlanmadı':d.answer?confidence[d.confidence]:'Boş'}</span><p style="overflow-wrap:anywhere">${esc(d?.answer||'—')}</p></div>${btn('Düzenle',['showSlot',j],'plain')}</div>`).join('')}</div>
 <aside class="panel side"><h2>${rows.length-n-blank} yanıt · ${blank} boş</h2>${err?'<p class="hint warn">'+esc(err)+'</p>':''}${n?`<p>${n} soruda yanıt veya eminlik seçimi eksik.</p>${btn('İlk eksiğe dön',['resume',working.id],'primary')}`:`<p class="muted">${note}</p><div class="rule"></div>${btn('Testi değerlendir','sendExam','primary')}`}</aside></div>`)
}
async function sendExam(){
 if(pending)return;
 pending=true;const id=working.id;
 render('study',`<div class="panel"><div class="eyebrow">${esc(working.name)}</div><h1>Yanıtların kontrol ediliyor…</h1></div>`);
 try{
  await saving;
  const result=await act('submit',{run:id,online:false});
  if(!result.ready)throw Error(result.error||'Yanıtların henüz değerlendirilemedi.');
  st=await act('state');
  pending=false;summary(id)
 }catch(e){pending=false;finishScreen(e.message)}
}
const markText={ok:'Tam doğru',partial:'Kısmen doğru',blank:'Boş',wrong:'Yanlış',pending:'İnceleme bekliyor'};
function stats(rows){
 let sure=rows.filter(x=>x.correct&&x.confidence===2).length;
 return `<div class="panel"><div class="counts">${Object.entries(markText).map(([k,t])=>{let n=rows.filter(x=>x.grade===k).length;return k==='pending'&&!n?'':`<div class="stat"><div class="num">${n}</div>${t}</div>`}).join('')}</div><p class="muted">Emin ve doğru &nbsp; ${sure} / ${rows.length} &nbsp; · &nbsp; ${rows.filter(x=>x.correct&&x.confidence===0).length} doğru yanıt tahminle geldi. Kısmi yanıtlar ayrıca gösterilir.</p></div>`
}
function detail(a){
 const q=Q[a.qid],canReview=!a.archived&&['O','B'].includes(q.kind)&&a.answer.trim();
 const self=a.source==='Kendi kontrolün';
 return `<details class="note" id="answer-${a.id}"><summary><span class="tag ${a.correct?'':'warn'}">${a.position+1} · ${markText[a.grade]}</span> &nbsp; ${esc(q.prompt.slice(0,89))}${q.prompt.length>89?'…':''}</summary>
 <p class="pre">${esc(q.prompt)}</p><p class="muted pre">Cevabın · ${esc(a.answer||'Boş')}${a.answer?' · '+confidence[a.confidence]:''}</p>
 <div class="hint"><b>${esc(a.source)}</b><p>${esc(a.reason||q.why)}</p></div>
 <p><strong>Beklenen yanıt</strong> &nbsp; ${esc(q.answer)}</p>${a.reason&&a.reason!==q.why?'<p>'+esc(q.why)+'</p>':''}<span class="ref">${esc(ref(q))} &nbsp; / &nbsp; ${q.id} · ${esc(a.feedback)}</span>
 ${canReview?`<div class="selfReview"><label for="reason-${a.id}">Cevabını karşılaştırıp değerlendirebilirsin.</label>
 <textarea rows="2" maxlength="5000" id="reason-${a.id}" placeholder="İstersen gerekçeni yaz.">${self?esc(a.reason):''}</textarea>
 <div class="flex">${['ok','partial','wrong'].map(g=>btn(markText[g],['mark',a.id,g],a.grade===g?'chosen':'')).join('')}</div></div>`:''}
 </details>`
}
async function mark(id,grade){
 if(pending)return;
 const a=st.history.find(x=>x.id===id);
 const c=$('#rating')?.value,note=$('#note')?.value;
 const reasons=[...document.querySelectorAll('textarea[id^=reason-]')].map(e=>[e.id,e.value]);
 const expanded=[...document.querySelectorAll('details[open]')].map(e=>e.id);
 pending=true;
 st=await act('review',{id,grade,reason:$('#reason-'+id).value});
 pending=false;summary(a.run);
 if(c){$('#rating').value=c;$('#note').value=note}
 for(const [key,value] of reasons){if($('#'+key))$('#'+key).value=value}
 for(const key of expanded){if(key&&$('#'+key))$('#'+key).open=true}
 $('#answer-'+id)?.scrollIntoView({block:'start'});
 say('Değerlendirmen ve tekrar takvimin güncellendi.')
}
function exportAnswers(id){
 const r=run(id);
 if(!r?.finish)return;
 const lines=['İç Hizmet Kanunu',r.name+' — '+textDay(r.finish),''];
 for(const a of done(id)){
  const q=Q[a.qid];
  lines.push((a.position+1)+'. '+q.prompt,'Cevabım — '+(a.answer||'Boş'),
   'Değerlendirme — '+markText[a.grade],'Beklenen yanıt — '+q.answer,
   'Açıklama — '+q.why,ref(q),'');
 }
 const anchor=document.createElement('a');
 const url=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/plain;charset=utf-8'}));
 anchor.href=url;anchor.download='Sınav - İç Hizmet Kanunu - Oturum '+id+'.txt';
 document.body.append(anchor);anchor.click();anchor.remove();
 setTimeout(()=>URL.revokeObjectURL(url),5000)
}
function summary(id){
 let a=done(id),r=run(id),c=st.comments.find(c=>c.run===id),weak=a.filter(x=>!x.correct||x.confidence<2),fix=a.filter(x=>!x.correct).sort((x,y)=>Number(y.grade==='pending')-Number(x.grade==='pending'));
 if(r.archived)return archiveView(r,a);
 render('history',`<div class="spread gap"><div><div class="eyebrow">Oturum sonucu</div><h1>${esc(r.name)}</h1></div><div class="flex">${btn('Yanıtları indir',['exportAnswers',id])}${btn('Bugüne dön','go')}</div></div>
 ${stats(a)}<div class="split"><article><div class="panel"><h2>Cevapların</h2>${a.some(x=>x.grade==='pending')?'<p class="hint">İnceleme bekleyen yanıtların var. İlgili soruyu açıp beklenen cevapla karşılaştırarak puanlayabilir veya daha sonra inceleyebilirsin.</p>':''}${a.some(x=>['partial','wrong'].includes(x.grade)&&x.confidence===2)?'<p class="hint"><b>Emin olduğun hâlde eksik kalanlar</b><br>'+a.filter(x=>['partial','wrong'].includes(x.grade)&&x.confidence===2).map(x=>x.qid+' · '+esc(ref(Q[x.qid]))).join('<br>')+'</p>':''}<p class="muted">Soruyu açarak cevabını, değerlendirmeyi ve maddeyi karşılaştır.</p>
 ${fix.length?btn('Önce eksikler · '+fix.length+' soru',['targeted',id],'primary top'):''} ${weak.length>fix.length?btn('Tereddütlerle birlikte · '+weak.length,['retry',id],'top'):''}
 <div class="top">${fix.concat(a.filter(x=>x.correct&&x.confidence<2),a.filter(x=>x.correct&&x.confidence===2)).map(detail).join('')}</div></div></article>
 <aside><div class="panel"><h2>Bu tur nasıldı?</h2><p class="muted">Gelecek oturumu şekillendirmek için geri bildirimini kaydet.</p><select aria-label="Oturum değerlendirmesi" id="rating" class="top" style="width:100%">${['Değerlendirmedim','Çok kolay','Dengeli','Çok zor','Çok uzun','İfade sorunu var'].map(v=>`<option ${v===c?.rating?'selected':''}>${v}</option>`).join('')}</select><textarea class="top" maxlength="1400" placeholder="Hangi soruda takıldın? Neyi değiştirelim?" id="note" aria-label="Oturum notu">${esc(c?.note)}</textarea>${btn('Notu kaydet',['reflect',id],'primary')}</div><div class="panel"><h3>Türlere göre doğru sayısı</h3>${Object.entries(formats).map(([k,t])=>{let set=a.filter(x=>Q[x.qid].kind===k);return set.length?`<div class="spread pad"><span>${t}</span><b>${set.filter(x=>x.correct).length} / ${set.length}</b></div>`:''}).join('')}</div></aside></div>`)
}
function targeted(id){start('Eksikler · '+id,done(id).filter(a=>!a.correct).map(a=>a.qid))}
function retry(id){start('Eksiklere dönüş',done(id).filter(a=>!a.correct||a.confidence<2).map(a=>a.qid))}
async function reflect(id){st=await act('reflect',{run:id,rating:$('#rating').value,note:$('#note').value});say('Değerlendirmen bu oturuma kaydedildi.')}
const latestByDate=()=>Object.values(latest()).sort((a,b)=>a.due.localeCompare(b.due));
function inspect(id){
 const a=st.history.find(x=>x.id===id);
 if(!a||a.archived)return;
 summary(a.run);
 const item=$('#answer-'+id);
 if(item){item.open=true;item.scrollIntoView({block:'start'});item.querySelector('summary').focus({preventScroll:true})}
}
function errorList(last){
 const missed=last.filter(a=>!a.correct);
 if(!missed.length)return `<section class="panel"><h2>${last.length?'Son yanıtlarının hepsi doğru':'Henüz değerlendirilen yanıtın yok'}</h2><p>${last.length?'Tekrar tarihlerini takvimden görebilirsin.':'Bir oturumu değerlendirdiğinde yanlış, kısmi ve boş yanıtlarını burada inceleyebilirsin.'}</p><div class="flex top">${last.length?btn('Tekrar takvimini aç',['openStage',7],'primary'):btn('Aktif hatırlamaya git',['openStage',4],'primary')}${btn('Soru bankasını aç',['openStage',5])}</div></section>`;
 return `<section class="panel"><h2>İncelenecek yanıtlar · ${missed.length}</h2>${missed.map(a=>`<div class="rowlist spread"><div><span class="tag warn">${markText[a.grade]}</span> <span class="ref">${esc(ref(Q[a.qid]))}</span><p>${esc(Q[a.qid].prompt)}</p></div>${btn('Yanıtı incele',['inspect',a.id])}</div>`).join('')}</section>`;
}
function results(analysis=false){
 const last=latestByDate();
 render('history',stageNav(6)+`<div class="spread"><div><div class="eyebrow">Her sorunun son yanıtı</div><h1>${analysis?'Hata analizi':'Sonuçlarım'}</h1></div>${btn('Yedek indir','backup')}</div>
 ${last.length?stats(last):analysis?'':'<p class="panel">Hazırlık sonrası değerlendirilen yanıtın yok. Sonuçların bir oturumu tamamladığında burada görünecek.</p>'}
 ${analysis?errorList(last):''}
 <div class="split"><article><div class="panel"><h2>Oturumlar</h2>${st.runs.length?st.runs.map(r=>`<div class="rowlist spread"><div><b>${r.archived?'Hazırlık öncesi deneme':esc(r.name)}</b><div class="muted">${textDay(r.start)} · ${r.archived?'Arşiv · Hesap dışı':countRun(r.id)+' / '+r.items.length+' yanıt · '+(r.finish?done(r.id).filter(x=>x.correct).length+" tam doğru":"Taslak")}</div></div>${btn(r.archived?'Arşivi aç':r.finish?'Sonuç':'Devam',['resume',r.id])}</div>`).join(''):btn('Defteri aç',['go','book'],'primary')}</div>
 ${analysis?'':calendarHelp()}</article><article>${reviewQueue(last)}</article></div>`);
}
function calendarHelp(){
 return `<div class="panel"><h2>Tekrar takvimi</h2><p class="muted">Yanlış, kısmi ve boş cevaplar 10 dakika sonra tekrar listesine girer. O gün doğru yanıtlarsan ertesi gün de sorulur. Tahminle doğru 1, tereddütle doğru 3, art arda emin doğrular 7, 15 ve 30 gün sonra gelir.</p><p class="muted">İnceleme bekleyenler bir gün sonra yeniden sorulur.</p></div>`;
}
function reviewQueue(last){
 const now=due().length;
 return `<div class="panel"><div class="spread"><h2>Sıradaki tekrarlar</h2>${now?btn('Tekrarı başlat','review','primary'):''}</div>
 ${last.length?`<b>${now} soru hazır</b>`:'<p class="muted">Henüz planlanmış tekrarın yok. Bir oturumu değerlendirdiğinde her sorunun tekrar tarihi burada görünecek.</p>'}
 ${last.map(a=>`<div class="spread rowlist"><span>${esc(a.qid)} · ${esc(ref(Q[a.qid]))}</span><span class="muted">${a.due<=st.now?'Şimdi':textDay(a.due)+(a.due.slice(11,16)==='00:00'?'':' · '+a.due.slice(11,16))}</span></div>`).join('')}</div>`;
}
function reviewPlan(){
 render('review',stageNav(7)+`<div class="spread"><h1>Aralıklı tekrar</h1>${btn('Takvimi yenile',['openStage',7])}</div>
 <div class="split top"><section>${reviewQueue(latestByDate())}</section><aside>${calendarHelp()}<div class="panel"><h2>Hızlı tekrar kartları</h2><p class="muted">İstediğin 10 kartlık grubu seçerek çalışabilirsin.</p><div class="flex top">${cardButtons()}</div></div></aside></div>`);
}
function cardButtons(){
 return Array.from({length:9},(_,i)=>btn((10*i+1)+'–'+(10*i+10),['old',i,true])).join('');
}

function opts(items){return items.map(([id,t])=>`<option value="${esc(id)}">${esc(t)}</option>`).join('')}
function practice(manual=false){
 if(!manual&&practiceIntro())return;
 render('practice',stageNav(5)+`<div class="eyebrow">72 yeni soru &nbsp; / &nbsp; 120 önceki soru &nbsp; / &nbsp; 90 tekrar kartı</div><h1>Soru bankası</h1><div class="panel top"><h2>Kendi oturumunu oluştur</h2>
 <div class="flex"><select id="unit" aria-label="Konu" >${opts([['pilot','İlk grup · m. 1–34/A'],...names.map((n,i)=>[i,n]),['all','Tüm sorular ve kartlar']])}</select><select id="type" aria-label="Soru türü" >${opts([['','Her soru türü'],...Object.entries(formats)])}</select><select id="level" aria-label="Zorluk" >${opts([['','Tüm düzeyler'],[1,'Kolay'],[2,'Orta'],[3,'Zor']])}</select>
 <select id="scope" aria-label="Soru durumu" >${opts([['all','Tümü'],['fresh','Çözmediklerim'],['wrong','Eksik veya yanlış'],['unsure','Emin olmadıklarım'],['flag','Zor veya belirsiz']])}</select><select id="size" aria-label="Soru sayısı" >${opts([6,12,24,50,120].map(n=>[n,n+' soru']).concat([[300,'Tüm eşleşmeler']]))}</select></div>
 <div class="spread top"><span id="found" class="muted"></span>${btn('Karıştır ve başla','custom','primary','id="build"')}</div></div>
 <div class="panel"><h2>Karışık oturumlar · m. 1–34/A</h2><div class="flex top">${D.packs.map((p,i)=>btn('Oturum 0'+(i+1),['pack',i])).join('')}</div></div><div class="two"><div class="panel"><h2>Önceki banka</h2><p>Kanunun farklı bölümlerinden 120 soruyu 10 oturumda sırayla çözebilirsin.</p><div class="flex top">${Array.from({length:10},(_,i)=>btn((12*i+1)+'–'+(12*i+12),['old',i])).join('')}</div></div><div class="panel"><h2>Hızlı tekrar kartları</h2><p>Kanunun tamamına yayılan 90 kısa soruyu 10’ar kartlık gruplarla tekrar et.</p><div class="flex top">${cardButtons()}</div></div></div>`);
 $('#size').value='12';filterQs()
}
function old(i,card=false){let n=card?10:12;start((card?'Kartlar':'Önceki banka')+' · '+(i+1),Object.keys(Q).filter(k=>k.startsWith(card?'K':'S')).slice(i*n,i*n+n))}
function filterQs(){
 let u=$('#unit').value,k=$('#type').value,l=$('#level').value,s=$('#scope').value,m=latest();
 let ids=Object.values(Q).filter(q=>{
 let a=m[q.id];return (u==='all'||(u==='pilot'?q.unit<3:q.unit==u))&&(!k||k===q.kind)&&(!l||q.level==l)&&(s==='all'||(s==='fresh'&&!a)||(a&&((s==='wrong'&&!a.correct)||(s==='unsure'&&a.confidence<2)||(s==='flag'&&['Zor','Belirsiz'].includes(a.feedback)))))
 }).map(q=>q.id);
 $('#found').textContent=ids.length+' eşleşme · '+Math.min(ids.length,Number($('#size').value))+' soru seçilecek.';$('#build').disabled=!ids.length;
 return ids
}
function custom(){start('Özel çalışma',shuffle(filterQs()).slice(0,Number($('#size').value)))}
function library(){
 let n=D.facts.filter(f=>f.qty).length;
 render('library',`<div class="eyebrow">Madde 1–34/A &nbsp; / &nbsp; Ayrıntılı çalışma</div><h1>Bilgi envanteri</h1>
 <div class="panel"><div class="spread"><h3>${n} / ${D.facts.length} kaydın soru bağlantısı var</h3><span class="tag">72 yeni soru</span></div>
 ${track(n,D.facts.length)}<p class="muted">Bağlantı, bilginin bir soruyla ilişkisini gösterir. Her ayrıntının ayrı ölçüldüğü anlamına gelmez. Mülga bent soru dışında tutuldu.</p>
 <details class="top"><summary>Öncelik puanları ne anlama geliyor?</summary><p>Soruya elverişlilik %35, karıştırılma %25, unutulma %20 ve temel önem %20 ağırlık taşır. Her ölçüt 1–5 arası değerlendirilir. A 85–100, B 70–84, C 50–69, D 0–49. Bunlar çalışma önerisidir. Sınav tahmini değildir.</p></details></div>
 <div class="flex"><select id="mode" aria-label="Envanter görünümü" >${opts([['','Tüm kayıtlar'],['pit','Çeldiriciler'],['gap','Soruyla eşleşmeyenler'],['note','Tüm kanun · 167 not']])}</select>
 <select id="band" aria-label="Öncelik grubu" >${opts([['','Her öncelik'],...Array.from('ABCD',c=>[c,c+' grubu'])])}</select>
 <select id="category" aria-label="Bilgi türü" >${opts([['','Bütün türler'],...Array.from(new Set(D.facts.map(f=>f.cat)),c=>[c,c])])}</select>
 <input aria-label="Envanterde ara" id="find" type="search"  placeholder="Madde, kavram veya ifade…" style="flex:1"><span id="count"></span></div>
 <div id="matches" class="panel top"></div>`);findFacts()
}
function findFacts(){
 const mode=$('#mode').value,word=$('#find').value.toLocaleLowerCase('tr').trim(),band=$('#band').value,cat=$('#category').value,notes=mode==='note';
 $('#band').disabled=$('#category').disabled=notes;
 let sel=(notes?D.notes:D.facts).filter(f=>(notes||((!band||band===f.band)&&(!cat||cat===f.cat)&&(mode!=='gap'||!f.qty)))&&[f.id,f.cat,ref(f),f.title,f.text,f.trap].join(' ').toLocaleLowerCase('tr').includes(word));
 $('#count').textContent=sel.length+' kayıt';
 $('#matches').innerHTML=sel.map((f,i)=>`<div class="note"><div class="spread"><h3>${esc(f.title)}</h3><span class="ref">${esc(ref(f))}</span></div>${notes?`<span class="muted">${esc(D.parts[f.part][1])}</span>`:`<div class="muted">${esc(f.cat)} · ${f.band} grubu · ${f.score} puan · ${f.qty} soru</div>`}<p>${esc(mode==='pit'?f.trap:f.text)}</p>
 ${notes?'':`<details><summary>${mode==='pit'?'Kural':'Ayrım'} ve bağlantılar</summary><p>${esc(mode==='pit'?f.text:f.trap)}</p><p class="muted">${esc(f.id)} &nbsp; / &nbsp; Elverişlilik · Karışma · Unutma · Önem &nbsp; ${f.values.join(' / ')}</p>${f.qty&&prepDone()&&recalled()?btn('İlgili soruları çöz',['related',D.facts.indexOf(f)],'plain'):''}</details>`}</div>`).join('')||'Eşleşme yok. Filtreleri değiştirebilirsin.'
}
function related(i){let f=D.facts[i];start(f.title,Object.keys(Q).filter(id=>Q[id].ids.includes(f.id)))}
window.examBeforeLeave=async ()=>{
 await Promise.all([memoQueue,saving])
};
const commands={go,openStage,inspect,restore,backup,readPart,resume,review,summary,toggleRead,practice,
 recallStart,choose,step,flag,backSlot,finishScreen,showSlot,sendExam,mark,targeted,
 retry,reflect,custom,pack,old,related,exportAnswers};
async function onAction(e){
 const target=e.target.closest('button,a');
 if(!target)return;
 if(target.tagName==='A'&&!target.target&&!target.hasAttribute('download')&&target.getAttribute('href')!=='#screen'){
  if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.defaultPrevented)return;
  e.preventDefault();
  if(pending)return say('İşlem tamamlanınca tekrar dene.');
  await window.examBeforeLeave();
  await window.examFlush?.();
  location.assign(target.href);
  return
 }
 if(pending||target.disabled)return;
 if(target.id==='account')return go('settings');
 if(target.dataset.stage)return openStage(Number(target.dataset.stage));
 if(target.dataset.section)return readPart(target.dataset.section);
 if(target.dataset.choice!=null)return pick(Number(target.dataset.choice));
 if(!target.dataset.do)return;
 const [op,...args]=JSON.parse(target.dataset.do);
 if(Object.hasOwn(commands,op))await commands[op](...args)
}
document.addEventListener('click',e=>onAction(e).catch(handleError));
out.addEventListener('change',e=>{
 const {id,value}=e.target;
 if(id==='part'||id==='section'){readPart(value).catch(handleError);return}
 if(id==='focusPart')return filterBook();
 if(['unit','type','level','scope','size'].includes(id))return filterQs();
 if(['mode','band','category'].includes(id))return findFacts()
});
out.addEventListener('input',e=>{
 const {id,value}=e.target;
 if(id==='own')return updateMemo(value);
 if(id==='short')return typeAnswer(value);
 if(id==='word')return filterBook();
 if(id==='find')return findFacts()
});
window.addEventListener('unhandledrejection',event=>handleError(event.reason));
st=await act('state');
home();
setInterval(async()=>{
 if((page==='home'||page==='review')&&!pending&&!document.hidden){
  const atPage=page,n=due().length,refreshed=await act('state');
  if(page===atPage&&!pending){st=refreshed;if(n!==due().length)page==='home'?home():reviewPlan()}
 }
},30000)
})().catch(error=>{
 const screen=document.getElementById('screen');
 screen.textContent=error?.message||'Ders açılamadı. Sayfayı yenile.';
});
