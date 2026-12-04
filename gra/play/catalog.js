'use strict';
globalThis.SlowolotCatalog=(()=>{
 let query='',opened=false;
 const fold=s=>s.toLocaleLowerCase('pl').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ł/g,'l');
 const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function render(selected){
  const previous=document.querySelector('[data-catalog]');if(previous)opened=previous.open;
  return `<div class="packs">${Slowolot.CATEGORY_PACKS.map((p,i)=>`<button type="button" class="btn pack" data-action="pack" data-index="${i}" title="${escape(p.description)}">${p.emoji} ${p.name}</button>`).join('')}</div><div class="chips">${selected.map((c,i)=>`<button type="button" data-action="remove-category" data-index="${i}">${Slowolot.CATEGORY_OPTIONS.find(o=>o.name===c)?.emoji||'✨'} ${escape(c)} <span aria-label="Usuń">×</span></button>`).join('')}</div><details data-catalog ${opened?'open':''}><summary>Dobierz z ${Slowolot.CATEGORY_OPTIONS.length} kategorii · wybrano ${selected.length}/12</summary><label class="sr-only" for="category-search">Szukaj kategorii</label><input id="category-search" data-catalog-search type="search" placeholder="Szukaj, np. muzyka, rzeka…" value="${escape(query)}" autocomplete="off"><div class="catalog">${Slowolot.CATEGORY_OPTIONS.map((c,i)=>`<button type="button" data-action="category" data-index="${i}" data-search="${escape(fold(c.name))}" aria-pressed="${selected.includes(c.name)}" ${fold(c.name).includes(fold(query))?'':'hidden'}>${c.emoji} ${c.name}</button>`).join('')}</div><p class="note" data-no-categories ${Slowolot.CATEGORY_OPTIONS.some(c=>fold(c.name).includes(fold(query)))?'hidden':''}>Nie ma takiej kategorii? Dodaj własną poniżej.</p></details>`;
 }
 document.addEventListener('input',e=>{
  if(!e.target.matches('[data-catalog-search]'))return;query=e.target.value;let visible=0;
  document.querySelectorAll('[data-search]').forEach(b=>{b.hidden=!b.dataset.search.includes(fold(query));if(!b.hidden)visible++;});
  const note=document.querySelector('[data-no-categories]');if(note)note.hidden=visible>0;
 });
 return {render};
})();
