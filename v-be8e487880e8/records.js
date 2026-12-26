const mode='sinav.211.mode', guestKey='sinav.211.guest.1';
const tag='sinav211', version=1;
const home=new URL('../index.html',import.meta.url);
export const accountUrl=()=>new URL('../index.html#sinav',import.meta.url).href;
const tip=t=>{document.getElementById('syncStatus').textContent=t};
const timed=(p,ms=12000)=>Promise.race([p,new Promise((_,bad)=>setTimeout(()=>bad(Error('Bağlantı bekleniyor.')),ms))]);
const empty=()=>({format:tag,version,study:null,blank:null});
export function parse(text){
 const b=JSON.parse(text);
 if(b?.format!==tag||b.version!==version||!(b.study===null||(typeof b.study==='object'&&Array.isArray(b.study?.runs)&&Array.isArray(b.study?.history))))throw Error('Bu dosya Sınav ilerleme dosyası değil.');
 if(b.blank!==null){
   const {rounds,scope,active}=b.blank;
   if(!Array.isArray(rounds)||!Number.isInteger(active)||!rounds[active]||typeof scope!=='string'||!rounds.every(r=>r&&typeof r==='object'&&!Array.isArray(r)&&Object.entries(r).every(([k,v])=>/^(?:[1-9]|[1-8]\d|90)$/.test(k)&&typeof v==='string')))throw Error('Boş tablo verisi okunamadı.');
 }
 return {format:tag,version,study:b.study,blank:b.blank};
}
export function backup(data,title='İlerlemem'){
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
 a.download='Sınav - '+title+' - '+new Date().toISOString().slice(0,10)+'.json';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
export function failure(err){
 console.warn('Sınav',err?.code||err?.name||'Bağlantı');
 const box=document.createElement('div');
 box.style.cssText='width:min(92%,550px);padding:28px;margin:14vh auto;background:white;border:1px solid #c5d7d0;border-radius:18px;font:16px/1.6 Segoe UI, sans-serif;color:#0a3739';
 box.innerHTML='<h2>Çalışma kaydı açılamadı</h2><p>Bağlantını kontrol edip yeniden dene. Google oturumun sona erdiyse seçim ekranından tekrar giriş yapabilirsin. Kayıtların üzerine yazılmadı.</p><button>Yeniden dene</button> &nbsp; <a>Seçim ekranına dön</a>';
 box.querySelector('a').href=accountUrl();
 box.querySelector('button').onclick=()=>location.reload();
 document.body.replaceChildren(box);
}
export async function openRecords(){
 const how=sessionStorage.getItem(mode);
 const cloud=how==='guest'?null:await timed(import('./cloud.js').then(x=>x.connect()));
 if(how!=='guest'&&!cloud){sessionStorage.removeItem(mode);location.replace(accountUrl());return null}
 const user=cloud?.user??null, key=user?'sinav.211.pending.'+user.uid:guestKey;
 let rev=0, current=empty(), saved, dirty=false, ongoing=null, timer, blocked=false, ended=false;
 function endSession(){
   if(ended)return;
   ended=true;
   clearTimeout(timer);
   sessionStorage.removeItem(mode);
   document.body.hidden=true;
   location.replace(home.href);
 }
 if(user){
   sessionStorage.setItem(mode,'google');
   cloud.onSessionEnd(endSession);
   const server=await timed(cloud.read());
   if(ended)return null;
   if(server){current=parse(server.content);rev=server.revision}
   saved=JSON.stringify(current);
   const stash=sessionStorage.getItem(key);
   if(stash){
    const s=JSON.parse(stash);
    if(s.content!==saved){
      if(s.revision===rev) {current=parse(s.content);dirty=true}
      else if(confirm('Bu sekmede kaydedilmemiş bir çalışma var. Başka bir cihazdaki kayıt daha yeni. Bu sekmedeki sürümü indirip buluttan devam etmek ister misin?')){
       backup(parse(s.content),'Bekleyen kayıt');sessionStorage.removeItem(key);
      }else throw Error('Bekleyen değişiklik korundu.');
    }else sessionStorage.removeItem(key);
   }
 }else{
   const raw=localStorage.getItem(key);
   if(raw)current=parse(raw);
   saved=JSON.stringify(current);
 }
 function ok(){tip(user?'Eşitlendi':'Bu tarayıcıda')}
 function conflict(){
   blocked=true;
   tip('Kayıtlar farklı');
   const panel=document.createElement('aside');
   panel.style.cssText='position:fixed;bottom:12px;left:50%;transform:translateX(-50%);width:min(560px,92%);background:#fff6e3;border:1px solid #a65721;color:#522d0a;padding:20px;border-radius:12px;box-shadow:0 3px 15px #0002;z-index:30000';
   panel.innerHTML='<b>Başka bir sekme veya cihaz kayıtları güncelledi.</b><p>Bu sekmedeki değişiklikler otomatik olarak birleştirilemedi. Buradaki kopyayı indir ve güncel kayıtla devam et.</p><button>Kopyayı indir ve yenile</button>';
   panel.querySelector('button').onclick=()=>{backup(current,'Çakışan kayıt');if(user)sessionStorage.removeItem(key);dirty=false;location.reload()};
   document.body.append(panel);
 }
 function cache(){
   if(user){
     if(dirty)sessionStorage.setItem(key,JSON.stringify({revision:rev,content:JSON.stringify(current)}));
     else sessionStorage.removeItem(key);
   }
 }
 async function write(){
   while(dirty&&!blocked&&!ended){
    const next=JSON.stringify(current);
    if(next.length>=2000000)throw Error('Kayıt çok büyük. Yedek indir.');
    if(user){
      const result=await cloud.write(rev,next);
      if(ended)return;
      if(!result||result.content!==next){conflict();break}
      rev=result.revision;
    }else{
      const prior=localStorage.getItem(key);
      if(prior&&prior!==saved&&prior!==next){conflict();break}
      localStorage.setItem(key,next);
    }
    saved=next;dirty=JSON.stringify(current)!==saved;cache();
   }
   if(!dirty)ok();
 }
 async function flush(){
   clearTimeout(timer);
   if(ended)return;
   if(blocked)throw Error('Kayıtlar farklı. Önce yerel kopyayı indir.');
   if(!dirty&&!ongoing)return;
   if(!ongoing)ongoing=write().finally(()=>{ongoing=null});
   try{await timed(ongoing,8500)}
   catch(err){tip('Eşitleme bekliyor');throw Error('Kayıt bekliyor. İnternet bağlantını kontrol et veya yedek indir.')}
   if(blocked)throw Error('Kayıtlar farklı. Önce yerel kopyayı indir.');
 }
 const attempt=()=>flush().catch(()=>{});
 function replace(next,delay=400){
   if(ended)return;
   current=next;
   if(!ongoing&&JSON.stringify(current)===saved){dirty=false;cache();if(!blocked)ok();return}
   dirty=true;
   if(!blocked)tip(user?'Eşitleniyor…':'Kaydediliyor…');
   try{cache()}catch{tip('Sekme alanı dolu')}
   clearTimeout(timer);
   if(!user)attempt();
   else timer=setTimeout(attempt,delay);
 }
 async function check(){
   if(ended||blocked||document.hidden)return;
   if(dirty||ongoing){attempt();return}
   try{
    const remote=user?await timed(cloud.read()):null;
    const other=user?remote?.revision>rev:(localStorage.getItem(key)||JSON.stringify(empty()))!==saved;
    if(!dirty&&!ongoing&&other)location.reload();
    else if(!dirty&&!ongoing)ok();
   }catch{tip('Bağlantı bekleniyor')}
 }
 window.addEventListener('beforeunload',e=>{if(dirty&&!ended){attempt();e.preventDefault();e.returnValue=''}});
 window.addEventListener('online',check);
 window.addEventListener('offline',()=>{if(user)tip('Çevrimdışı')});
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)attempt();else check()});
 if(!user)window.addEventListener('storage',e=>{if(e.key===key)check()});
 if(dirty)attempt();else ok();
 return {
  user,get:()=>current,replace,flush,
  edit(part,value){replace({...current,[part]:value})},
  async leave(){
   await flush();
   if(user&&!ended){await cloud.logout();endSession()}
   else location.assign(accountUrl());
  }
 };
}
