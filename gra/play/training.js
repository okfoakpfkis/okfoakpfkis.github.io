'use strict';
if(!globalThis.crypto.randomUUID)globalThis.crypto.randomUUID=function(){return '10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));};
const api=Slowolot,app=document.getElementById('app');let session=null,selected=[...api.DEFAULT_CATEGORIES],names=['Gracz 1'],rounds=5,seconds=60;
try{const s=JSON.parse(localStorage.getItem('slowolot:offline:v1')||'null');if(s&&s.version===1&&['handoff','countdown','typing','review','finished'].includes(s.phase)&&s.room?.players?.length)session=s;}catch{}
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=a=>(a||[]).reduce((x,y)=>x+y,0);
const emoji=c=>api.CATEGORY_OPTIONS.find(o=>o.name===c)?.emoji||'✍️';
function persist(){try{if(session)localStorage.setItem('slowolot:offline:v1',JSON.stringify(session));else localStorage.removeItem('slowolot:offline:v1');}catch{}}
function message(s){const e=document.getElementById('message');e.textContent=s;e.className='show';setTimeout(()=>e.className='',3500);}
function act(fn){try{fn();persist();render();}catch(e){message(e.message||'Nie udało się wykonać tej czynności.');}}
function button(action,label,cls='primary',extra=''){return `<button type="button" class="btn ${cls}" data-action="${action}" ${extra}>${label}</button>`;}
function rules(){return '<div class="rules"><span><b>5</b>powtórzona</span><span><b>10</b>unikalna</span><span><b>15</b>jedyna poprawna</span></div>';}
function heading(eyebrow,title,description){return `<div class="heading"><span class="eyebrow">${eyebrow}</span><h1>${title}</h1><p>${description}</p></div>`;}
function renderSetup(){
 app.innerHTML=heading('TELEFON WĘDRUJE, POMYSŁY LECĄ','Gramy bez internetu.','Solo albo 2–6 osób przy jednym telefonie. Każdy wpisuje odpowiedzi po kolei, bez podglądania.')+`<img class="hero" src="hero.webp" alt="Globus, domki i literki"><section class="card"><h2>Wasza ekipa</h2><div class="players">${names.map((n,i)=>`<label>Gracz ${i+1}<div class="inline"><input aria-label="Gracz ${i+1}" maxlength="20" data-name="${i}" value="${escape(n)}" autocomplete="off">${i>0?button('remove-player','×','small secondary',`data-index="${i}" aria-label="Usuń gracza ${i+1}"`):''}</div></label>`).join('')}</div>${names.length<6?button('add-player','+ Dodaj gracza','secondary'):''}<h2>Kategorie</h2>${SlowolotCatalog.render(selected)}<div class="inline"><input id="custom" maxlength="36" placeholder="Własna kategoria…" aria-label="Własna kategoria">${button('add-category','+','small secondary','aria-label="Dodaj kategorię"')}</div><div class="settings"><label>Liczba rund<select id="rounds" aria-label="Liczba rund">${[1,3,5,10,15].map(n=>`<option ${n===rounds?'selected':''}>${n}</option>`).join('')}</select></label><label>Czas na osobę<select id="seconds" aria-label="Czas na osobę">${[30,60,90,120,180].map(n=>`<option value="${n}" ${n===seconds?'selected':''}>${n} sekund</option>`).join('')}</select></label></div>${rules()}<p class="note">Nieznane słowa i własne kategorie rozstrzygacie wspólnie po rundzie. W trybie solo za poprawną odpowiedź otrzymujesz 15 pkt.</p>${button('create','Zaczynamy  →')}</section><p class="foot">Gra zapisuje się tylko na tym urządzeniu.</p>`;
}
function render(){
 if(session&&api.openTurnIfReady(session))persist();
 SlowolotMatchBreak.update(session ? 'local' : '',session?.phase==='finished'&&!session?.room.endedEarly);
 renderContent();
 const key=session?[session.phase,session.room.current?.id,session.turn,session.voter,session.passVote].join('/'):'setup';
 SlowolotReview.transition(app,key);
}
function endControls(){return '<nav class="match-actions" aria-label="Zakończenie gry">'+button('end-match','Zakończ mecz','secondary')+button('menu','Nowa gra','danger')+'</nav>';}
function renderContent(){
 if(!session){renderSetup();return;}
 const v=api.view(session),r=v.current;
 if(session.phase==='handoff'){
  const p=v.players[session.turn];
  app.innerHTML=heading(`RUNDA ${r.number} Z ${v.config.rounds}`,`Teraz ${escape(p.name)}.`,'Przekaż telefon tej osobie. Po dotknięciu przycisku zacznie się odliczanie. Literę zobaczysz na starcie.')+`<div class="handoff card"><div class="avatar huge color-${session.turn%3}">${escape(p.name[0])}</div><h2>${escape(p.name)}</h2><p>${session.turn+1} z ${v.players.length} · ${v.config.seconds} sekund</p>${button('begin','Mam telefon. Zaczynamy!')}</div><p class="note center">Odpowiedzi pozostałych zobaczycie po zakończeniu rundy.</p>${endControls()}`;return;
 }
 if(session.phase==='countdown'){
  const player=v.players[session.turn];
  SlowolotFlight.countdown(app,r.id+'/'+session.turn,r.number,v.config.rounds,player.name+' · '+v.config.seconds+' s na odpowiedzi',api.turnOpensAt(session)-Date.now());
  if(!app.querySelector('.match-actions'))app.insertAdjacentHTML('beforeend',endControls());
  return;
 }
 if(session.phase==='typing'){
  const p=v.players[session.turn];
  app.innerHTML=SlowolotFlight.roundHeader(r,v.config.rounds,escape(p.name))+`<section class="card"><div class="fields">${v.config.categories.map((c,i)=>`<label for="answer-${i}">${emoji(c)} ${escape(c)}<input id="answer-${i}" data-answer="${i}" maxlength="80" value="${escape(session.draft[i]||'')}" placeholder="${r.letter}…" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="${i===v.config.categories.length-1?'done':'next'}"></label>`).join('')}</div><div class="stop-row"><span>Gotowe? Oddaj telefon<br>kolejnej osobie.</span>${button('submit','STOP!','stop')}</div><p class="note">Odpowiedzi zapisują się na tym urządzeniu.</p></section>${endControls()}`;updateTimer();return;
 }
 if(session.phase==='review'){
  const voter=v.players.find(p=>p.id===v.me);
  if(session.passVote){
   const prompt=session.votesDone?'Przekaż telefon gospodarzowi, żeby zakończyć ocenę.':'Przekaż telefon tej osobie, żeby oddała swoje głosy.';
   app.innerHTML=heading(`RUNDA ${r.number}`,'Przekaż telefon',prompt)+`<section class="handoff card"><div class="avatar huge">${escape(voter.name[0])}</div><h2>${escape(voter.name)}</h2>${button('take-ballot',session.votesDone?'Mam telefon. Zobacz wyniki':'Mam telefon. Głosuję')}</section>${endControls()}`;return;
  }
  const note=r.pending?`Do rozstrzygnięcia: ${r.pending}. Teraz ocenia ${escape(voter.name)}.`:'Wszystkie odpowiedzi zostały ocenione.';
  app.innerHTML=heading(`RUNDA ${r.number} · LITERA ${r.letter}`,'Ocena odpowiedzi',note)+SlowolotReview.card(v)+ranking(v)+table(v,r)+endControls();return;
 }
 if(v.endedEarly){
  app.innerHTML=heading('MECZ ZAKOŃCZONY WCZEŚNIEJ','Jeszcze jedna gra?',`Runda ${v.endedEarly.round} została anulowana — bez punktów.`)+`<section class="card end-summary"><span class="end-symbol" aria-hidden="true">↻</span><h2>Gotowi na nowy start</h2><p>${v.history.length?'Poniżej wyniki ukończonych rund.':'Możecie od razu zagrać od początku.'}</p></section>`+(v.history.length?ranking(v):'')+`<div class="result-actions">${button('rematch','Nowy mecz z tą ekipą')}${button('menu','Zmień ustawienia gry','secondary')}</div>`;return;
 }
 const sorted=[...v.players].sort((a,b)=>b.total-a.total),top=sorted[0],winners=sorted.filter(p=>p.total===top.total),order=sorted.length>1?[sorted[1],sorted[0],...sorted.slice(2,3)]:sorted;
 app.innerHTML=`<div class="finish"><div class="trophy">🏆</div>${heading('KONIEC GRY',winners.length>1?'Mamy remis!':`${escape(top.name)} wygrywa!`,winners.length>1?winners.map(p=>escape(p.name)).join(' & '):'Dobre słowa. Dobra ekipa. Jeszcze raz?')}<div class="podium">${order.map(p=>{const rank=1+sorted.filter(q=>q.total>p.total).length;return `<div class="place p${Math.min(rank,3)}"><span class="avatar huge">${escape(p.name[0])}</span><strong>${escape(p.name)}</strong><small>${p.total} pkt</small><div>${rank}</div></div>`;}).join('')}</div></div>${ranking(v)}<div class="result-actions">${button('rematch','Gramy rewanż ↻')}${button('menu','Nowa gra','secondary')}</div>${v.history.map(r=>table(v,r)).join('')}`;
}
function ranking(v){return `<section class="card"><h2>🏆 Ranking ekipy</h2>${[...v.players].sort((a,b)=>b.total-a.total).map(p=>`<div class="rank"><span>${1+v.players.filter(q=>q.total>p.total).length}</span><strong>${escape(p.name)}</strong><b>${p.total}<small> pkt</small></b></div>`).join('')}</section>`;}
function table(v,r){return `<section class="card" data-table-block><span class="eyebrow">RUNDA ${r.number} · ${r.letter}</span><h2>Tabela odpowiedzi</h2><div class="scroll" tabindex="0" aria-label="Przewijana tabela odpowiedzi"><table><thead><tr><th>Gracz</th>${v.config.categories.map(c=>`<th>${emoji(c)} ${escape(c)}</th>`).join('')}<th>Punkty</th></tr></thead><tbody>${v.players.map(p=>`<tr><th>${escape(p.name)}</th>${v.config.categories.map((c,i)=>`<td>${escape(r.answers[p.id]?.[i]||'—')}<small class="score s${r.scores[p.id]?.[i]||0}">${r.checks?.[p.id]?.[i]?.status==='unknown'?'do oceny':`${r.scores[p.id]?.[i]||0} pkt`}</small></td>`).join('')}<td><b>${sum(r.scores[p.id])}</b></td></tr>`).join('')}</tbody></table></div><nav class="table-arrows" aria-label="Kolumny tabeli"><button type="button" data-table-step="-1" aria-label="Poprzednia kolumna">←</button><span>Przewiń tabelę</span><button type="button" data-table-step="1" aria-label="Następna kolumna">→</button></nav></section>`;}
function updateTimer(){
 if(session?.phase==='countdown'){
  if(api.openTurnIfReady(session)){persist();render();}
  else renderContent();
  return;
 }
 if(session?.phase!=='typing')return;const t=Math.max(0,Math.ceil((session.deadline-Date.now())/1000));
 const timer=document.getElementById('timer'),fill=document.getElementById('time-fill');if(timer){timer.textContent=`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`;timer.className=t<=10?'urgent':'';}
 if(fill)fill.style.width=`${Math.min(100,t/session.room.config.seconds*100)}%`;
 if(t===0)act(()=>api.submit(session));
}
app.addEventListener('input',e=>{const t=e.target;if(t.hasAttribute('data-answer')&&session?.phase==='typing'){session.draft[Number(t.dataset.answer)]=t.value;persist();}if(t.hasAttribute('data-name'))names[Number(t.dataset.name)]=t.value;});
app.addEventListener('change',e=>{if(e.target.id==='rounds')rounds=Number(e.target.value);if(e.target.id==='seconds')seconds=Number(e.target.value);});
app.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.hasAttribute('data-answer')){e.preventDefault();const i=Number(e.target.dataset.answer);const n=document.getElementById('answer-'+(i+1));if(n)n.focus();else e.target.blur();}if(e.key==='Enter'&&e.target.id==='custom'){e.preventDefault();app.querySelector('[data-action="add-category"]').click();}});
app.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,i=Number(b.dataset.index);
 if(a==='end-match'&&confirm('Zakończyć mecz teraz? Bieżąca runda nie da punktów.'))return act(()=>api.finishEarly(session));
 if(a==='create')return act(()=>{session=api.create(names,{categories:selected,rounds,seconds,grace:0});});
 if(a==='begin')return act(()=>api.beginTurn(session));
 if(a==='submit')return act(()=>api.submit(session));
 if(a==='take-ballot')return act(()=>api.takeBallot(session));
 if(a==='next')return act(()=>{api.next(session);});
 if(a==='rematch')return SlowolotMatchBreak.leave(()=>act(()=>{session=api.create(session.room.players.map(p=>p.name),session.room.config);}));
 if(a==='menu'){if(session.phase!=='finished'&&!confirm('Zakończyć tę lokalną grę i utworzyć nową?'))return;return SlowolotMatchBreak.leave(()=>{clearLocalMatch();render();});}
 if(a==='add-player'){names.push('Gracz '+(names.length+1));render();return;}
 if(a==='remove-player'){names.splice(i,1);render();return;}
 if(a==='pack'){selected=[...api.CATEGORY_PACKS[i].categories];render();return;}
 if(a==='remove-category'){selected.splice(i,1);render();return;}
 if(a==='category'){const c=api.CATEGORY_OPTIONS[i].name;if(selected.includes(c))selected=selected.filter(x=>x!==c);else if(selected.length<12)selected.push(c);else return message('Maksymalnie 12 kategorii.');render();return;}
 if(a==='add-category'){const field=document.getElementById('custom'),c=field.value.trim();if(!c)return;if(selected.length>=12)return message('Maksymalnie 12 kategorii.');if(selected.some(v=>v.toLocaleLowerCase('pl')===c.toLocaleLowerCase('pl')))return message('Ta kategoria już jest na liście.');selected.push(c);render();}
});
SlowolotReview.bind(app,render,(action,playerId,index,accepted)=>act(()=>{
 if(action==='judge')api.judge(session,playerId,index,accepted);
 else api.vote(session,playerId,index,accepted,action==='tie');
}));
setInterval(updateTimer,250);document.addEventListener('visibilitychange',updateTimer);render();

function clearLocalMatch(){
 if(session){names=session.room.players.map(p=>p.name);selected=[...session.room.config.categories];rounds=session.room.config.rounds;seconds=session.room.config.seconds;}
 session=null;persist();
}
window.slowolotLeaveForMenu=async()=>{clearLocalMatch();};
