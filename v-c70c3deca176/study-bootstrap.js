import './engine.js';
import {openRecords,backup,parse,failure} from './records.js';
const el=id=>document.getElementById(id);
async function start(){
 const [store,data]=await Promise.all([openRecords(),fetch(new URL('./course.json',import.meta.url)).then(r=>{if(!r.ok)throw Error('Ders yüklenemedi.');return r.json()})]);
 if(!store)return;
 const engine=new window.ExamEngine(data,store.get().study);
 window.examData=data;
 window.examUser=store.user;
 window.examFlush=store.flush;
 el('user').textContent=store.user?.displayName?.split(' ')[0]||(store.user?'Google hesabı':'Misafir');
 el('logout').textContent=store.user?'Çıkış':'Giriş yap';
 el('logout').onclick=async()=>{
   try{await window.examBeforeLeave?.();await store.leave()}
   catch(e){alert(e.message)}
 };
 function restore(){
   const input=document.createElement('input');
   input.type='file';input.accept='.json,application/json';
   input.onchange=async()=>{
     const file=input.files[0];if(!file)return;
     try{
       if(file.size>6000000)throw Error();
       const next=parse((await file.text()).replace(/^\uFEFF/,''));
       if(next.study)next.study=new window.ExamEngine(data,next.study).snapshot();
       if(!next.blank)next.blank=store.get().blank;
       if(JSON.stringify(next).length>=2000000)throw Error();
       const count=next.study?.history?.length||0;
       const dst=store.user?'Google hesabına ('+(store.user.email||store.user.displayName)+')':'bu tarayıcıdaki misafir alanına';
       if(!confirm(file.name+' dosyasında '+count+' soru yanıtı var. Bu dosyayı '+dst+' aktarmak istiyor musun? Varsa önceki çalışma kaydının yedeği indirilir ve yerine dosyadaki kayıt geçer.'))return;
       await store.flush();
       if(store.get().study||store.get().blank)backup(store.get(),'Aktarım öncesi');
       store.replace(next,0);
       try{await store.flush();location.reload()}catch(e){alert(e.message)}
     }catch{alert('Dosya aktarılamadı. Geçerli bir Sınav ilerleme dosyası (.json) seç.')}
   };
   input.click();
 }
 window.examCall=async(method,v={})=>{
  if(method==='restore')return restore();
  if(method==='backup'){backup({...store.get(),study:engine.snapshot()});return true}
  const result=engine.op(method,v);
  if(method!=='state'&&method!=='init')store.edit('study',engine.snapshot());
  return result;
 };
 if(store.user&&!store.get().study){
   const card=document.createElement('aside');
   card.style.cssText='background:#fdf2d7;padding:12px 4%;display:flex;align-items:center;justify-content:center;gap:12px;flex-wrap:wrap;color:#173e3d';
   card.innerHTML='<span>Masaüstündeki çalışmana devam etmek için ilerleme dosyanı bir kez seç.</span><button type="button">Dosyayı aktar</button><button type="button" aria-label="Kapat">×</button>';
   card.querySelector('button').onclick=restore;
   card.lastChild.onclick=()=>card.remove();
   document.querySelector('header').after(card);
 }
 await import('./study.js');
}
start().catch(failure);
