// Keep the domain's home URL when the root entry forwards here.
if(location.pathname==='/sinav/'&&location.hash==='#ana-sayfa'){
 history.replaceState(null,'','/'+location.search);
}
const el=id=>document.getElementById(id);
const gate=el('gate'),btn=el('google'),guest=el('guest'),status=el('status');
const enter=el('enter'),label=enter.querySelector('.start').firstChild;
let api=null;
function clearHash(){
 if(location.hash==='#sinav')history.replaceState(null,'',location.pathname+location.search);
}
const go=mode=>{
 sessionStorage.setItem('sinav.211.mode',mode);
 clearHash();
 location.assign(new URL('./study.html',import.meta.url).href);
};
async function show(){
 if(enter.disabled||gate.open)return;
 enter.disabled=true;
 enter.setAttribute('aria-busy','true');
 label.nodeValue='Açılıyor… ';
 btn.disabled=true;
 let timer;
 try{
  api=await Promise.race([
    import('./auth.js').then(async mod=>{await mod.ready;return mod}),
    new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),12000)})
  ]);
  if(api.auth.currentUser){go('google');return}
  status.textContent='';
  btn.disabled=false;
 }catch{
  status.textContent='Google bağlantısı kurulamadı. Bağlantını kontrol edip sayfayı yenile veya misafir olarak devam et.';
 }finally{
  clearTimeout(timer);
  enter.disabled=false;
  enter.removeAttribute('aria-busy');
  label.nodeValue='Sınav’ı aç ';
 }
 gate.showModal();
}
btn.onclick=async()=>{
 btn.disabled=guest.disabled=true;
 status.textContent='Hesabını Google penceresinden seç.';
 try{
  if(!api.auth.currentUser)await api.login();
  go('google');
 }catch(e){
   status.textContent=({
     'auth/popup-closed-by-user':'Giriş penceresi kapatıldı. Tekrar deneyebilirsin.',
     'auth/popup-blocked':'Google ile giriş için bu sitenin açılır pencerelerine izin ver.',
     'auth/network-request-failed':'Google bağlantısı kurulamadı. İnternet bağlantını kontrol et.',
     'auth/unauthorized-domain':'Bu adres henüz Google girişi için yetkilendirilmemiş.'
   })[e.code]||'Google girişi tamamlanamadı. Bu tarayıcıda oturum verilerine izin verip yeniden dene.';
 }finally{btn.disabled=guest.disabled=false}
};
guest.onclick=()=>{
 try{go('guest')}
 catch{status.textContent='Tarayıcında site verilerinin kaydına izin verip yeniden dene.'}
};
enter.onclick=show;
el('close').onclick=()=>gate.close();
gate.addEventListener('close',clearHash);
gate.addEventListener('click',e=>{if(e.target===gate&&e.clientX&&(e.clientX<gate.getBoundingClientRect().left||e.clientX>gate.getBoundingClientRect().right))gate.close()});
if(location.hash==='#sinav')show();
addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
