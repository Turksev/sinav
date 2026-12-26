const el=id=>document.getElementById(id);
const gate=el('gate'),btn=el('google'),guest=el('guest'),status=el('status');
let api=null,init;
const go=mode=>{
 sessionStorage.setItem('sinav.211.mode',mode);
 location.assign(new URL('./study.html',import.meta.url).href);
};
async function show(){
 if(!gate.open)gate.showModal();
 btn.disabled=true;status.textContent='Google bağlantısı hazırlanıyor…';
 try{
  init??=import('./auth.js');
  api=await init;
  await api.ready;
  const u=api.auth.currentUser;
  btn.querySelector('span').textContent=u?((u.displayName?.split(' ')[0]||'Hesabım')+' ile devam et'):'Google ile giriş yap';
  guest.textContent=u?'Hesaptan çık':'Misafir olarak çalış';
  status.textContent='';
  btn.disabled=false;
 }catch{
  status.textContent='Google bağlantısı kurulamadı. Bağlantını kontrol edip sayfayı yenile veya misafir olarak devam et.';
 }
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
guest.onclick=async()=>{
 try{
  if(api?.auth?.currentUser){await api.logout();await show();return}
  go('guest');
 }catch{status.textContent='Tarayıcında site verilerinin kaydına izin verip yeniden dene.'}
};
el('enter').onclick=show;
el('close').onclick=()=>gate.close();
gate.addEventListener('close',()=>{if(location.hash)history.replaceState(null,'',location.pathname)});
gate.addEventListener('click',e=>{if(e.target===gate&&e.clientX&&(e.clientX<gate.getBoundingClientRect().left||e.clientX>gate.getBoundingClientRect().right))gate.close()});
if(location.hash==='#sinav')show();
addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
