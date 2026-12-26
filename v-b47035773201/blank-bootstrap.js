import {openRecords,failure} from './records.js';
async function main(){
 const store=await openRecords();if(!store)return;
 window.startBlank({
  load:()=>store.get().blank?JSON.stringify(store.get().blank):null,
  save:json=>store.edit('blank',JSON.parse(json)),
  subscribe:()=>{} // records.js reloads on external revision changes when the tab regains focus.
 });
 document.addEventListener('click',async event=>{
   const link=event.target.closest('a[href]');
   if(!link||link.target||link.download||event.defaultPrevented||event.ctrlKey||event.metaKey)return;
   event.preventDefault();
   try{await store.flush();location.assign(link.href)}catch(e){alert(e.message)}
 });
}
main().catch(failure);
