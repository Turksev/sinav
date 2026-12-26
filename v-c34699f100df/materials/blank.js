window.startBlank = function startBlank(sync){
'use strict';
const el=id=>document.getElementById(id);
el('screen').removeAttribute('data-loading');
const {rows,headers}=JSON.parse(el('data').textContent);
const groups=new Map([['',rows]]);
function node(tag,text,parent){
 const n=document.createElement(tag);
 if(text!=null)n.textContent=text;
 parent.append(n);return n;
}
function groupList(name,entries){
 const box=node('optgroup',null,el('scope'));box.label=name;
 for(const [key,caption,items] of entries){
  groups.set(key,items);
  box.append(new Option(caption,key));
 }
}
groupList('10’ar satır',Array.from({length:Math.ceil(rows.length/10)},(_,i)=>{
 const from=i*10,to=Math.min(from+10,rows.length);
 return ['g'+i,(from+1)+'–'+to+'. satırlar',rows.slice(from,to)];
}));
groupList('Bilgi türü',[...new Set(rows.map(r=>r[1]))].map(kind=>{
 const subset=rows.filter(r=>r[1]===kind);
 return [kind,kind+' ('+subset.length+')',subset];
}));
for(const title of headers)node('th',title,el('head')).scope='col';
function readState(value){
 if(!value)return {rounds:[{}],active:0,scope:''};
 const s=JSON.parse(value);
 if(!s||!Array.isArray(s.rounds)||!s.rounds.length||!s.rounds.every(r=>r&&typeof r==='object'&&Object.values(r).every(v=>typeof v==='string')))throw new Error('Kayıt açılamadı');
 if(!Number.isInteger(s.active)||!s.rounds[s.active])s.active=0;
 if(!groups.has(s.scope))s.scope='';
 return s;
}
let state=readState(),offline=false;
function warning(){
 offline=true;el('store').className='warn';
 el('store').textContent='Kayıt yapılamıyor. Kapatmadan önce cevaplarını indir.';
}
try{state=readState(sync.load())}catch(e){warning()}
function save(){
 if(offline)return;
 try{
  sync.save(JSON.stringify(state));
 }catch(e){warning()}
}

const answers=()=>state.rounds[state.active];
const chosen=()=>groups.get(state.scope);
const filled=([no])=>Boolean(answers()[no]?.trim());
function update(){
 const total=rows.filter(filled).length, list=chosen(), left=list.filter(r=>!filled(r)).length;
 el('count').textContent=total+' / '+rows.length;
 el('progress').max=rows.length;el('progress').value=total;
 el('subset').textContent=left?left+' satır boş'+(state.scope?' (seçimde)':''):'Görünen satırlar dolu';
 el('next').disabled=!left;
 el('download').disabled=!total;
 el('new').disabled=state.active===state.rounds.length-1&&!total;
 el('more').hidden=!/^g\d+$/.test(state.scope)||!groups.has('g'+(Number(state.scope.slice(1))+1));
}
function fit(input){
 input.style.height='auto';input.style.height=(input.scrollHeight+3)+'px';
 input.classList.toggle('filled',!!input.value.trim());
}
function resizeAnswers(){
 const all=[...el('body').querySelectorAll('textarea')];
 all.forEach(box=>box.style.height='auto');
 const heights=all.map(box=>box.scrollHeight+3);
 all.forEach((box,i)=>{
  box.style.height=heights[i]+'px';
  box.classList.toggle('filled',!!box.value.trim());
 });
}
function showRounds(){
 el('round').replaceChildren();
 state.rounds.forEach((r,i)=>el('round').add(new Option((i+1)+'. tur',String(i))));
 el('round').value=String(state.active);
}
function draw(){
 showRounds();el('scope').value=state.scope;
 const holder=document.createDocumentFragment();
 for(const [no,type,prompt,,article,pages] of chosen()){
  const tr=node('tr',null,holder);
  node('td',no,tr);node('td',type,tr);
  const label=node('label',prompt,node('td',null,tr));
  const box=node('textarea',null,node('td',null,tr));
  label.htmlFor=box.id='answer'+no;
  box.rows=1;box.autocomplete='off';box.spellcheck=false;
  box.value=answers()[no]??'';
  box.onkeydown=e=>{
   if(e.key!=='Enter'||(!e.ctrlKey&&!e.metaKey)||e.isComposing)return;
   const target=tr.nextElementSibling?.querySelector('textarea');
   if(target){e.preventDefault();target.focus()}
  };
  box.oninput=()=>{
   if(box.value)answers()[no]=box.value;else delete answers()[no];
   fit(box);update();save();
  };
  node('td',article,tr);
  const references=node('td',null,tr);
  for(const page of pages.split(', ')){
   if(references.childNodes.length)references.append(', ');
   const a=node('a',page,references);
   a.href='law.pdf#page='+parseInt(page);
   a.rel='noopener noreferrer';a.target='_blank';
   a.setAttribute('aria-label','PDF sayfa '+page);
  }
 }
 el('body').replaceChildren(holder);resizeAnswers();update();
}
function changeView(){save();draw();window.scrollTo(0,0)}
el('scope').onchange=e=>{state.scope=e.target.value;changeView()};
el('more').onclick=()=>{state.scope='g'+(Number(state.scope.slice(1))+1);changeView()};
el('round').onchange=e=>{state.active=Number(e.target.value);changeView()};
el('new').onclick=()=>{
 if(Object.values(state.rounds.at(-1)).some(a=>a.trim()))state.rounds.push({});
 state.active=state.rounds.length-1;changeView();
};
el('next').onclick=()=>{
 const row=chosen().find(r=>!filled(r));if(!row)return;
 const input=el('answer'+row[0]);input.focus({preventScroll:true});input.scrollIntoView({block:'center'});
};
el('download').onclick=()=>{
 const contents=['211 sayılı Türk Silahlı Kuvvetleri İç Hizmet Kanunu','Sayılar ve süreler  /  '+(state.active+1)+'. tur',rows.filter(filled).length+' / '+rows.length+' satır dolu',''];
 for(const [no,kind,q,,art,page] of rows.filter(filled)){
  contents.push(no+'. '+q,'Cevabım — '+answers()[no].trim(),'Madde '+art+'   PDF s. '+page,'');
 }
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob(['\ufeff'+contents.join('\r\n')],{type:'text/plain;charset=utf-8'}));
 a.download='211 - Sayılar ve Süreler - '+(state.active+1)+'. Tur.txt';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
function preparePrint(){
 const list=chosen(), holder=document.createDocumentFragment();
 for(let i=0;i<list.length;i+=10){
  const sheet=node('section',null,holder);sheet.className='sheet';
  const line=node('div',null,sheet);line.className='flex spread label';
  node('span','211 SAYILI İÇ HİZMET KANUNU',line);node('span','Tarih  ____ / ____ / ______',line);
  node('h2','Sayılar ve süreler',sheet);
  const table=node('table',null,sheet);
  const cols=node('colgroup',null,table);
  for(const width of [6,44,36,14])node('col',null,cols).style.width=width+'%';
  const head=node('tr',null,node('thead',null,table));
  for(const title of ['No.','Hatırlatma','Cevabım','Kaynak'])node('th',title,head);
  const body=node('tbody',null,table);
  for(const [no,kind,q,,art,page] of list.slice(i,i+10)){
   const tr=node('tr',null,body);
   node('td',no,tr);node('small',kind,node('td',q,tr));node('td',null,tr);
   node('small','s. '+page,node('td','m. '+art,tr));
  }
  const foot=node('div',null,sheet);foot.className='bottom flex spread';
  node('span','SINAV   /   '+el('scope').selectedOptions[0].textContent,foot);
  node('span',(i/10+1)+' / '+Math.ceil(list.length/10),foot);
 }
 el('paper').replaceChildren(holder);
}
window.addEventListener('beforeprint',preparePrint);
window.addEventListener('afterprint',()=>{el('paper').replaceChildren();requestAnimationFrame(resizeAnswers)});
el('print').onclick=()=>{preparePrint();window.print()};
window.addEventListener('resize',resizeAnswers);
sync.subscribe(json=>{
 if(offline)return;
 try{
  const incoming=readState(json);
  if(!json || incoming.active!==state.active || incoming.scope!==state.scope){
   state=incoming;
   draw();
   return;
  }
  state=incoming;
  showRounds();
  for(const [no] of chosen()){
   const box=el('answer'+no), text=answers()[no]??'';
   if(box.value!==text)box.value=text;
  }
  resizeAnswers();update();
 }catch(e){warning()}
});
el('top').onclick=()=>window.scrollTo(0,0);
window.onscroll=()=>{el('top').hidden=window.scrollY<280};
draw();
};

