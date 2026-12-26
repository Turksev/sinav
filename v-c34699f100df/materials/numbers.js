'use strict';
const el=id=>document.getElementById(id),data=JSON.parse(el('data').textContent);
const lower=t=>t.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replaceAll('ı','i').replaceAll('/','.');
const nums={bir:1,iki:2,uc:3,dort:4,bes:5,alti:6,yedi:7,sekiz:8,dokuz:9,'yirmi dort':24};
const norm=v=>lower(v).replace(/\b(yirmi dort|bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz)\s+(?=(?:ay|yil|saat|gun|kisi|defa))/g,(_,n)=>nums[n]+' ').replace(/\b(?:madde|m\.)\s*(?=\d)/g,'m. ');
const items=data.rows.map((r,i)=>({r,i,s:norm(r.slice(0,4).join(' ')),v:norm(r[2]),m:norm(r[4]),p:parseInt(r[5])}));
const modes={'Tümü':()=>true,'Süre ve sıklık':a=>['Süre','Sıklık','Geçiş süresi'].includes(a.r[0]),'Sayı ve oran':a=>['Sayı','Oran'].includes(a.r[0]),'Sıra ve denklik':a=>['Sıra','Denklik'].includes(a.r[0]),'Zaman ifadeleri':a=>a.r[0]==='Zaman ifadesi'};
let mode='Tümü';
for(const t of data.headers){let th=document.createElement('th');th.scope='col';th.textContent=t;el('headers').append(th)}
for(const g of [...new Set(items.map(a=>a.r[0]))].sort((a,b)=>a.localeCompare(b,'tr')))el('group').add(new Option(g,g));
for(const name of Object.keys(modes)){let b=document.createElement('button');b.textContent=name;b.onclick=()=>{mode=name;el('group').value='';draw()};el('modes').append(b)}
function match(a,word){
 if(word==='ertesi gun')return a.v.includes(word);
 if(/^m\. \d+(?:\.[abc])?$/.test(word)){
  let n=word.slice(3);
  return a.m.split(/, | ve |–/).some(v=>v===n||v.startsWith(n+'.'));
 }
 if(/^\d+ (?:ay|yil|saat|gun|kisi|defa)$/.test(word))return new RegExp('(^|[^0-9])'+word+'(?![0-9])').test(a.v);
 if(/^\d+$/.test(word))return new RegExp('(^|[^0-9])'+word+'(?![0-9])').test(a.s+' '+a.m);
 return a.s.includes(word)||a.m.includes(word);
}
function draw(){
 const g=el('group').value,q=norm(el('search').value).trim().match(/(?:ertesi gun|m\.\s+\d+(?:\.[abc])?|\d+\s+(?:ay|yil|saat|gun|kisi|defa)\b|\S+)/g)||[],order=el('sort').value;
 let set=items.filter(a=>modes[mode](a)&&(!g||a.r[0]===g)&&q.every(word=>match(a,word)));
 if(order==='page')set.sort((a,b)=>a.p-b.p||a.m.localeCompare(b.m,'tr',{numeric:true})||a.i-b.i);
 if(order==='subject')set.sort((a,b)=>a.r[1].localeCompare(b.r[1],'tr'));
 for(const b of el('modes').children){let yes=b.textContent===mode;b.classList.toggle('on',yes);b.setAttribute('aria-pressed',String(yes))}
 const frag=document.createDocumentFragment();
 let prior='';
 for(const a of set){
  const tr=document.createElement('tr');
  if(a.r[0]==='Geçiş süresi')tr.classList.add('once');
  const group=Object.keys(modes).slice(1).find(k=>modes[k](a));
  if(!order&&prior&&prior!==group)tr.classList.add('break');
  prior=group;
  a.r.forEach((v,j)=>{let td=document.createElement('td');
   if(j===5){
    for(const p of v.split(', ')){
      const link=document.createElement('a'); link.href='law.pdf#page='+parseInt(p);link.target='_blank';link.rel='noopener';link.textContent=p;link.title='PDF s. '+p;td.append(link);
    }
   }else td.textContent=v;
   tr.append(td)
  });frag.append(tr)
 }
 el('rows').replaceChildren(frag);el('count').textContent=set.length+' / '+items.length+' kayıt';el('empty').style.display=set.length?'none':'block'
}
function clearAll(word=''){el('search').value=word;mode='Tümü';el('group').value='';el('sort').value='';draw()}
el('search').oninput=draw;el('group').onchange=()=>{mode='Tümü';draw()};el('sort').onchange=draw;
el('reset').onclick=()=>clearAll();el('print').onclick=()=>window.print();
el('back').onclick=()=>window.scrollTo(0,0);window.onscroll=()=>el('back').style.display=window.scrollY>240?'block':'none';draw()
