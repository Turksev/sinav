'use strict';
const $ = selector => document.querySelector(selector);
const sections = Array.from(document.querySelectorAll('section'));
const buttons = Array.from(document.querySelectorAll('nav button'));
const menu = $('#menu'), search = $('#search'), status = $('#status');
const normalize = s => s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i').replace(/\s+/g,' ').trim();
const groups = sections.map(el => ({
  el, tab: Number(el.dataset.tab), part: Number(el.dataset.part),
  rows: Array.from(el.querySelectorAll('tbody tr'), row => ({row, val:normalize(row.textContent)}))
}));
let part=0, tab=0;
function draw(){
  const q=normalize(search.value);
  const looking=Boolean(q);
  let count=0;
  document.body.classList.toggle('searching',looking);
  groups.forEach(g=>{
    let hits=0;
    g.rows.forEach(({row,val})=>{
      const visible=!looking || val.includes(q);
      row.classList.toggle('miss',!visible);
      if(visible) hits++;
    });
    const show=looking ? hits>0 : g.tab===tab && (tab!==0 || g.part===part);
    g.el.classList.toggle('off',!show);
    if(show) count+=hits;
  });
  buttons.forEach((b,i)=>b.setAttribute('aria-current',String(!looking && i===tab)));
  menu.value=looking ? '' : String(tab);
  status.textContent=count ? count+' eşleşme' : 'Eşleşme bulunamadı. Daha kısa bir ifade dene.';
}
function go(t,p){
  tab=t;part=p;search.value='';draw();
  if(t===0) sections[part].querySelector('select').value=String(part);
  window.scrollTo(0,0);
  $('main').focus({preventScroll:true});
}
buttons.forEach((b,i)=>b.addEventListener('click',()=>go(i,part)));
menu.addEventListener('change',()=>go(Number(menu.value),part));
document.querySelectorAll('section select').forEach(s=>s.addEventListener('change',()=>go(0,Number(s.value))));
document.querySelectorAll('[data-move]').forEach(b=>b.addEventListener('click',()=>go(0,Number(b.dataset.move))));
document.querySelectorAll('[data-home]').forEach(b=>b.addEventListener('click',()=>go(0,part)));
search.addEventListener('input',()=>{draw();window.scrollTo(0,0);});
$('#clear').addEventListener('click',()=>go(tab,part));
$('#print').addEventListener('click',()=>window.print());
draw();
document.documentElement.classList.add('js');
