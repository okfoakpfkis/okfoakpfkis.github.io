'use strict';
const api=Slowolot,app=document.getElementById('app');
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sum=a=>(a||[]).reduce((x,y)=>x+y,0),emoji=c=>api.CATEGORY_OPTIONS.find(o=>o.name===c)?.emoji||'✨';
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback;}catch{return fallback;}};
const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{}};
let client=null,v=null,selected=[...api.DEFAULT_CATEGORIES],seconds=60,rounds=5,grace=5;
const duelPage=globalThis.location?.search==='?mode=duel';
const ROOM_KEY=duelPage?'slowolot:duel-room':'slowolot:room';
let duel=null,duelNotice='',leavingMenu=false,exitPromise=null;
let nickname=read('slowolot:nickname',''),joinCode='',savedCode=read(ROOM_KEY,''),busy=false,polling=false,epoch=0;
let draft=[],revision=0,dirty=false,draftKey='',saving=null,saveTimer=null,clockAt=performance.now(),serverAt=Date.now(),connection='Łączymy…';
let createId=read('slowolot:create-id',null),failed=false,ready=false,nextPoll=0,needsSession=false;
function message(s){const e=document.getElementById('message');e.textContent=s;e.className='show';setTimeout(()=>e.className='',4000);}
function button(action,label,cls='primary',extra=''){return `<button type="button" class="btn ${cls}" data-action="${action}" ${busy?'disabled':''} ${extra}>${label}</button>`;}
function rules(){return '<div class="rules"><span><b>5</b>powtórzona</span><span><b>10</b>unikalna</span><span><b>15</b>jedyna poprawna</span></div>';}
function heading(eyebrow,title,description){return `<div class="heading"><span class="eyebrow">${eyebrow}</span><h1>${title}</h1><p>${description}</p></div>`;}
function onlineNote(){return `<p id="connection" class="connection ${failed?'bad':''}" role="status">${escape(connection)}</p>`;}
function updateConnection(text,bad=false){connection=text;failed=bad;const el=document.getElementById('connection');if(el){el.textContent=text;el.className='connection'+(bad?' bad':'');}}
function authExpired(){needsSession=true;v=null;epoch++;clearTimeout(saveTimer);render();}
function saveDraft(){if(draftKey)write(draftKey,{answers:draft,revision});}
function now(){return serverAt+(performance.now()-clockAt);}
function accept(next){
 if(next?.code===v?.code && v?.status==='finished' && next.status==='lobby'){
  return SlowolotMatchBreak.leave(()=>applySnapshot(next));
 }
 applySnapshot(next);
}
function applySnapshot(next){
 if(leavingMenu)return;
 if(!next?.code||!Array.isArray(next.players))return;
 if(v?.code===next.code && (next.version<v.version || (next.version===v.version && next.serverTime<v.serverTime)))return;
 const previous=v;v=next;savedCode=v.code;write(ROOM_KEY,savedCode);serverAt=v.serverTime;clockAt=performance.now();
 if(v.status==='playing'&&!v.current.preparing){
  const key=`slowolot:draft:${v.code}:${v.current.id}:${v.me}`;
  if(key!==draftKey){
   draftKey=key;const stored=read(key,null),remote=Math.max(0,v.current.revision??-1);
   if(stored&&Array.isArray(stored.answers)&&stored.answers.length===v.config.categories.length&&Number.isSafeInteger(stored.revision)&&stored.revision>remote){draft=stored.answers;revision=stored.revision;dirty=true;}
   else{draft=v.config.categories.map((_,i)=>v.current.answers[v.me]?.[i]||'');revision=remote;dirty=false;}
  }else if(v.current.revision>=revision){dirty=false;}
 }else if(draftKey){
  // The authoritative deadline decides the accepted answers. Never replay late drafts into a later round.
  try{localStorage.removeItem(draftKey);}catch{}draftKey='';dirty=false;clearTimeout(saveTimer);
 }
 if(v.current?.preparing)nextPoll=Math.min(nextPoll,performance.now()+Math.max(0,v.current.startedAt-now()));
 updateConnection(dirty?'Zapisywanie odpowiedzi…':'Połączono z pokojem');
 if(previous?.status==='playing'&&v.status==='playing'&&previous.current?.id===v.current.id&&document.getElementById('timer'))updateHUD();
 else if(!previous||previous.version!==v.version||previous.code!==v.code)render();
 if(previous?.status==='lobby'&&v.status==='lobby'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const known=new Set(previous.players.map(player=>player.id));
  app.querySelectorAll('.lobby-player').forEach(row=>{
   if(!known.has(row.dataset.seat))row.animate?.([{opacity:.25,transform:'translateX(15px)'},{opacity:1,transform:'none'}],{duration:260,easing:'ease-out'});
  });
 }
 if(dirty&&!saving)saveTimer=setTimeout(flush,300);
}
const RULES_VERSION=1;
const RULES_KEY=duelPage?'slowolot:duel-rules':'slowolot:room-rules';
let acceptedRules=read(RULES_KEY,0)===RULES_VERSION;
function beforeOnline(){
 if(acceptedRules)return true;
 message('Aby grać online, zaakceptuj zasady gry online.');
 const input=document.getElementById('room-terms');
 input?.scrollIntoView({block:'center'});input?.focus({preventScroll:true});return false;
}
function identityFields(){
 return `<label for="nickname">Twój nick<input id="nickname" maxlength="20" value="${escape(nickname)}" autocomplete="nickname" placeholder="Jak Cię wołają?"></label><div class="room-rules"><details><summary>Zasady gry online</summary><p>Używaj pseudonimu. ${duelPage?'Rywal zobaczy Twój nick i odpowiedzi po rundzie. Możesz zgłosić lub zablokować rywala.':'Udostępniaj kod znajomym.'} Zabronione są nękanie, groźby, dyskryminacja, treści seksualne, przemoc oraz publikowanie cudzych danych. Zasady dotyczą nicków, kategorii i odpowiedzi. W „Pomoc i zgłoszenia” możesz zgłosić treść lub gracza wydawcy.</p></details><label><input id="room-terms" type="checkbox" ${acceptedRules?'checked':''}> Akceptuję zasady gry online</label></div>`;
}
function renderDuelSetup(){
 const entry=duel?.entry;
 if(entry){
  const canceling=entry.action==='duelCancel';
  app.innerHTML=heading('POJEDYNEK 1 NA 1',canceling?'Anulujemy wyszukiwanie…':'Szukamy rywala…',canceling?'Potwierdzamy wyjście z kolejki.':'Gra rozpocznie się, gdy dołączy drugi gracz.')+
   `<section class="card duel-wait"><div class="pairing" aria-hidden="true"><span>${escape(entry.name?.[0]||'T')}</span><i></i><span>?</span></div><p role="status">${escape(duel.notice||'')}</p>${button('duel-cancel','Anuluj szukanie','secondary',canceling?'disabled':'')}</section>`;
  return;
 }
 const session=needsSession?button('new-session','Rozpocznij nową sesję','secondary'):'';
 app.innerHTML=heading('POJEDYNEK 1 NA 1','Zagraj z losowym rywalem','Wpisz nick. Dobierzemy Ci drugą osobę, która teraz szuka gry.')+
  `<section class="card">${savedCode?button('resume','Wróć do pojedynku','secondary'):''}${identityFields()}<h2>Szybka gra</h2><p>3 rundy po 60 sekund · 5 sekund po STOP</p><div class="chips"><span>🌍 Państwo</span><span>🏙️ Miasto</span><span>🐾 Zwierzę</span><span>🌱 Roślina</span></div>${session||button('duel-search','Szukaj rywala →')}<p class="note" role="status">${escape(duelNotice)}</p></section>`;
}
function beginDuel(){
 const name=nickname.trim().replace(/\s+/g,' ');
 if(name.length<2||name.length>20){message('Wpisz nick od 2 do 20 znaków.');document.getElementById('nickname')?.focus();return;}
 if(!beforeOnline())return;
 v=null;epoch++;savedCode='';write(ROOM_KEY,'');duelNotice='';duel.start(name);
}
function matchControls(){
 if(v?.mode==='duel')return duelControls();
 return '<nav class="match-actions" aria-label="Zakończenie gry">'+(v?.me===v?.host?button('end-match','Zakończ mecz','secondary'): '<p>Chcesz zacząć od nowa?</p>')+button('exit-game','Opuść mecz','danger')+'</nav>';
}
function duelControls(){
 return '<div class="duel-actions">'+button('duel-quit','Poddaj pojedynek','text')+button('duel-block','Zablokuj rywala','text')+'</div>';
}
function renderSetup(){
 if(duelPage){renderDuelSetup();return;}
 app.innerHTML=heading('WASZA EKIPA. WASZE ZASADY.','Rzucamy literę?','Wpisz nick. Utwórz pokój albo dołącz kodem od znajomego.')+`${needsSession?`<section class="card"><h2>Dostęp gościa wygasł</h2><p>Rozpocznij nową sesję, aby znów tworzyć pokoje i dołączać do znajomych.</p>${button('new-session','Rozpocznij nową sesję')}</section>`:''}<img class="hero" src="hero.webp" alt="Globus, domki i literki">${savedCode?`<section class="card reconnect"><p>Masz zapisany pokój <strong>${escape(savedCode)}</strong>.</p>${button('resume','Wróć','secondary')}</section>`:''}<section class="card">${identityFields()}<h2>Dołącz do ekipy</h2><div class="inline"><input id="join-code" maxlength="8" value="${escape(joinCode)}" placeholder="Kod pokoju" aria-label="Kod pokoju" autocapitalize="characters" autocomplete="off" spellcheck="false">${button('join','Wejdź','secondary','style="width:auto"')}</div></section><section class="card"><h2>Albo stwórz własny pokój</h2>${SlowolotCatalog.render(selected)}<div class="inline"><input id="custom" maxlength="36" placeholder="Własna kategoria…" aria-label="Własna kategoria">${button('add-category','+','small secondary','aria-label="Dodaj kategorię"')}</div><div class="settings"><label>Liczba rund<select id="rounds">${[1,3,5,10,15].map(n=>`<option ${n===rounds?'selected':''}>${n}</option>`).join('')}</select></label><label>Czas rundy<select id="seconds">${[30,60,90,120,180].map(n=>`<option value="${n}" ${n===seconds?'selected':''}>${n} sekund</option>`).join('')}</select></label><label class="full-width">Czas na dopisanie po STOP<select id="grace">${[0,5,10].map(n=>`<option value="${n}" ${n===grace?'selected':''}>${n?n+' sekund':'Od razu koniec rundy'}</option>`).join('')}</select></label></div>${rules()}<p class="note">2–12 graczy. Słownik sprawdza znane hasła. Przy spornej odpowiedzi głosujecie wszyscy. Remis rozstrzyga gospodarz.</p>${button('create','Stwórz pokój  →')}</section><p class="foot">Do prywatnego pokoju wchodzicie kodem. Kod przekazuj swojej ekipie. Pokój wygasa po 48 godzinach. To urządzenie zapamiętuje dostęp; nie kasuj danych aplikacji w trakcie gry.</p>`;
}
function render(){
 if(!ready)return;
 SlowolotMatchBreak.update(v?.code || '',v?.status==='finished'&&!v?.endedEarly);
 renderContent();
 SlowolotReview.transition(app,[v?.code||'setup',v?.status,v?.current?.id].join('/'));
}
function renderContent(){
 if(!v){renderSetup();return;}
 const host=v.me===v.host,r=v.current;
 if(v.status==='lobby'){
  app.innerHTML=heading('POKÓJ GOTOWY DO LOTU','Zbieramy ekipę.',host?'Przekaż kod znajomym. Kiedy wszyscy dołączą, rozpocznij grę.':'Czekamy, aż gospodarz rozpocznie grę.')+`<section class="card"><span class="eyebrow">KOD DLA ZNAJOMYCH</span><div class="room-code"><input value="${v.code}" readonly aria-label="Kod pokoju" id="room-code"></div>${button('copy','Kopiuj kod pokoju','secondary')}${onlineNote()}<h2>Ekipa · ${v.players.length}/12</h2>${v.players.map((p,i)=>`<div class="lobby-player" data-seat="${p.id}"><span class="avatar color-${i%3}">${escape(p.name[0])}</span><strong>${escape(p.name)} ${p.id===v.me?'· Ty':''}<small>${p.id===v.host?' · gospodarz':''}</small></strong>${host&&p.id!==v.me?button('kick','×','small secondary',`data-player="${p.id}" aria-label="Usuń ${escape(p.name)}"`):''}</div>`).join('')}<p class="note">${v.config.rounds} rund · ${v.config.seconds} s · po STOP: ${v.config.grace} s</p><div class="chips">${v.config.categories.map(c=>`<span>${emoji(c)} ${escape(c)}</span>`).join('')}</div>${host?button('start',v.players.length<2?'Czekamy na jeszcze jedną osobę':'Wszyscy gotowi — gramy!','primary',v.players.length<2?'disabled':''):''}${button('leave','Opuść pokój','text leave')}</section>`;return;
 }
 if(v.status==='playing'&&r.preparing){
  showRoundIntro();return;
 }
 if(v.status==='playing'){
  app.innerHTML=SlowolotFlight.roundHeader(r,v.config.rounds,v.mode==='duel'?'Pojedynek 1 na 1':'Gra ze znajomymi')+`<div id="stop-notice"></div><section class="card"><div class="fields">${v.config.categories.map((c,i)=>`<label for="answer-${i}">${emoji(c)} ${escape(c)}<input id="answer-${i}" data-answer="${i}" maxlength="80" value="${escape(draft[i]||'')}" placeholder="${r.letter}…" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="${i===v.config.categories.length-1?'done':'next'}"></label>`).join('')}</div><div class="stop-row"><span>Masz przynajmniej<br>jedną odpowiedź?</span>${button('stop','STOP!','stop')}</div>${onlineNote()}<div id="player-progress" class="status-dots"></div><p class="note">Rywalom pokażemy Twoje odpowiedzi dopiero po rundzie.</p></section>${matchControls()}`;updateHUD();return;
 }
 if(v.status==='review'){
  const note=r.pending?`Do rozstrzygnięcia: ${r.pending}. ${v.reviewMode==='vote'?'Każdy gracz oddaje głos.':'Ocenia gospodarz.'}`:'Wszystkie odpowiedzi zostały ocenione.';
  app.innerHTML=heading(`RUNDA ${r.number} · LITERA ${r.letter}`,'Ocena odpowiedzi',note)+onlineNote()+SlowolotReview.card(v,busy)+ranking(v)+table(v,r)+matchControls();
  return;
 }
 const early=v.endedEarly;
 if(early){
  app.innerHTML=heading('MECZ ZAKOŃCZONY WCZEŚNIEJ','Gotowi na nową grę?',`${escape(early.by)} kończy mecz. Runda ${early.round} została anulowana — bez punktów.`)+`<section class="card end-summary"><span class="end-symbol" aria-hidden="true">↻</span><h2>Możecie zacząć od nowa</h2><p>${v.history.length?'Zachowaliśmy wyniki ukończonych rund.':'Ten mecz nie ma ukończonych rund.'}</p></section>`+(v.history.length?ranking(v):'')+`<div class="result-actions">${host?button('reset','Nowy mecz z tą ekipą'): '<p class="note center">Gospodarz może rozpocząć nowy mecz.</p>'}${button('home','Wybierz nowy pokój','secondary')}</div>`;return;
 }
 const sorted=[...v.players].sort((a,b)=>v.forfeitedBy?(Number(a.id===v.forfeitedBy)-Number(b.id===v.forfeitedBy)):b.total-a.total),top=sorted[0],winners=v.forfeitedBy?[top]:sorted.filter(p=>p.total===top.total),order=sorted.length>1?[sorted[1],sorted[0],...sorted.slice(2,3)]:sorted;
 app.innerHTML=`<div class="finish"><div class="trophy">🏆</div>${heading('KONIEC GRY',winners.length>1?'Mamy remis!':`${escape(top.name)} wygrywa!`,v.forfeitedBy?escape(v.players.find(p=>p.id===v.forfeitedBy)?.name)+' poddaje pojedynek.':winners.length>1?winners.map(p=>escape(p.name)).join(' & '):'Dobre słowa. Dobra ekipa. Jeszcze raz?')}<div class="podium">${order.map(p=>{const rank=v.forfeitedBy?1+sorted.indexOf(p):1+sorted.filter(q=>q.total>p.total).length;return `<div class="place p${Math.min(rank,3)}"><span class="avatar huge">${escape(p.name[0])}</span><strong>${escape(p.name)}</strong><small>${p.total} pkt</small><div>${rank}</div></div>`;}).join('')}</div></div>${onlineNote()}${ranking(v)}<div class="result-actions">${v.mode==='duel'?button('duel-again','Szukaj kolejnego rywala')+button('duel-block','Zablokuj rywala','text'):host?button('reset','Rewanż z tą samą ekipą ↻'):'<p class="note center">Gospodarz może rozpocząć rewanż.</p>'}${button('home',v.mode==='duel'?'Wróć do pojedynków':'Wróć do wyboru pokoju','secondary')}</div>${v.history.map(r=>table(v,r)).join('')}`;
}
function ranking(room){return `<section class="card"><h2>🏆 Ranking ekipy</h2>${[...room.players].sort((a,b)=>b.total-a.total).map(p=>`<div class="rank"><span>${1+room.players.filter(q=>q.total>p.total).length}</span><strong>${escape(p.name)}</strong><b>${p.total}<small> pkt</small></b></div>`).join('')}</section>`;}
function table(room,r){return `<section class="card"><span class="eyebrow">RUNDA ${r.number} · ${r.letter}</span><h2>Tabela odpowiedzi</h2><div class="scroll" tabindex="0" aria-label="Przewijana tabela odpowiedzi"><table><thead><tr><th>Gracz</th>${room.config.categories.map(c=>`<th>${emoji(c)} ${escape(c)}</th>`).join('')}<th>Punkty</th></tr></thead><tbody>${room.players.map(p=>`<tr><th>${escape(p.name)}</th>${room.config.categories.map((c,i)=>`<td>${escape(r.answers[p.id]?.[i]||'—')}<small class="score s${r.scores[p.id]?.[i]||0}">${r.checks?.[p.id]?.[i]?.status==='unknown'?'do oceny':`${r.scores[p.id]?.[i]||0} pkt`}</small></td>`).join('')}<td><b>${sum(r.scores[p.id])}</b></td></tr>`).join('')}</tbody></table></div><nav class="table-arrows" aria-label="Kolumny tabeli"><button type="button" data-table-step="-1" aria-label="Poprzednia kolumna">←</button><span>Przewiń tabelę</span><button type="button" data-table-step="1" aria-label="Następna kolumna">→</button></nav></section>`;}
function showRoundIntro(){
 const r=v.current;
 const peer=v.mode==='duel'?v.players.find(p=>p.id!==v.me):null;
 const detail=peer?'Grasz z '+peer.name:v.players.length+' graczy';
 SlowolotFlight.countdown(app,r.id,r.number,v.config.rounds,detail+' · '+v.config.seconds+' s na odpowiedzi',r.startedAt-now());
 if(!app.querySelector('.match-actions')&&!app.querySelector('.duel-actions'))app.insertAdjacentHTML('beforeend',matchControls());
}
function updateHUD(){
 if(v?.status!=='playing')return;
 if(v.current.preparing){
  showRoundIntro();
  if(now()>=v.current.startedAt && performance.now()>=nextPoll)poll();
  return;
 }
const r=v.current,t=Math.max(0,Math.ceil((r.endsAt-now())/1000));
 const timer=document.getElementById('timer'),fill=document.getElementById('time-fill');if(timer){timer.textContent=t?`${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`:'Koniec';timer.className=t<=10?'urgent':'';}if(fill)fill.style.width=`${Math.min(100,t/v.config.seconds*100)}%`;
 const notice=document.getElementById('stop-notice');if(notice)notice.innerHTML=r.stoppedBy?`<p class="notice">${escape(v.players.find(p=>p.id===r.stoppedBy)?.name||'Gracz')} naciska STOP! Dopisz ostatnie słowa.</p>`:'';
 const players=document.getElementById('player-progress');if(players)players.innerHTML=v.players.map(p=>`<span>${escape(p.name)} · ${p.id===v.me?draft.filter(s=>s.trim()).length:p.filled}/${v.config.categories.length}</span>`).join('');
 const stop=app.querySelector('[data-action="stop"]');if(stop)stop.disabled=busy||t===0||!!r.stoppedBy||!draft.some(s=>s.trim());
 app.querySelectorAll('[data-answer]').forEach(input=>input.disabled=busy||t===0);
 if(t===0&&performance.now()>nextPoll)poll();
}
async function flush(){
 clearTimeout(saveTimer);if(leavingMenu)return;if(saving)return saving;if(!dirty||v?.status!=='playing'||v.current.preparing||now()>=v.current.endsAt||!client)return;
 const currentEpoch=epoch,payload={action:'answers',code:v.code,round:v.current.number,roundId:v.current.id,answers:[...draft],revision};
 saving=(async()=>{try{const next=await client.request(payload);if(epoch===currentEpoch)accept(next);}catch(e){if(epoch===currentEpoch)updateConnection(e.status===409?'Ponawiamy zapis…':e.message,true);}finally{saving=null;}})();
 await saving;
 // Keystrokes during an in-flight save remain dirty and are sent with a higher revision.
 if(dirty&&epoch===currentEpoch&&v?.status==='playing'&&now()<v.current.endsAt)saveTimer=setTimeout(flush,failed?1800:300);
}
async function poll(){
 if(polling||!client||!v||document.hidden||leavingMenu)return;polling=true;const code=v.code,currentEpoch=epoch;nextPoll=performance.now()+2000;
 try{const next=await client.request({action:'get',code});if(currentEpoch===epoch)accept(next);}
 catch(e){if(currentEpoch===epoch){updateConnection(e.message,true);if(e.status===401){authExpired();}else if(e.status===404||e.status===403){v=null;savedCode='';write(ROOM_KEY,'');epoch++;message(e.message);render();}}}
 finally{
  polling=false;
  let delay=v?.status==='lobby'||v?.status==='review'?1000:2000;
  if(v?.current?.preparing)delay=Math.max(120,Math.min(1000,v.current.startedAt-now()));
  nextPoll=performance.now()+(failed?5000:delay);
 }
}
async function run(action,payload={}){
 if(busy||leavingMenu||!client)return;busy=true;app.querySelectorAll('[data-action]').forEach(b=>b.disabled=true);const currentEpoch=epoch;
 const pending=app.querySelector(`[data-action="${action==='get'?'resume':action}"]`);
 if(pending)pending.textContent=action==='create'?'Tworzymy pokój…':action==='join'?'Dołączamy do pokoju…':'Łączymy…';
 try{
  if(action==='stop'){await flush();if(v?.status!=='playing')return;payload={round:v.current.number,roundId:v.current.id,answers:[...draft],revision};}
  const next=await client.request({action,...(v?{code:v.code}:{}),...payload});
  if(epoch!==currentEpoch)return;
  if(next.left){v=null;savedCode='';write(ROOM_KEY,'');epoch++;}
  else {accept(next);if(action==='duelBlock')message('Rywal zablokowany.');}
  if(action==='create'){createId=null;write('slowolot:create-id',null);}
 }catch(e){message(e.message);updateConnection(e.message,true);if(e.status===401)authExpired();if((action==='get')&&(e.status===403||e.status===404)){savedCode='';write(ROOM_KEY,'');}}
 finally{busy=false;render();}
}
app.addEventListener('input',e=>{
 const t=e.target;
 if(t.id==='nickname'){nickname=t.value;write('slowolot:nickname',nickname);}if(t.id==='join-code'){joinCode=t.value.toUpperCase().replace(/\s/g,'');t.value=joinCode;}
 if(t.hasAttribute('data-answer')&&v?.status==='playing'&&now()<v.current.endsAt&&!busy){draft[Number(t.dataset.answer)]=t.value;revision++;dirty=true;saveDraft();updateConnection('Zapisywanie odpowiedzi…');clearTimeout(saveTimer);saveTimer=setTimeout(flush,500);updateHUD();}
});
app.addEventListener('change',e=>{
 if(e.target.id==='room-terms'){acceptedRules=e.target.checked;write(RULES_KEY,acceptedRules?RULES_VERSION:0);}
 if(e.target.id==='rounds')rounds=Number(e.target.value);if(e.target.id==='seconds')seconds=Number(e.target.value);if(e.target.id==='grace')grace=Number(e.target.value);});
app.addEventListener('keydown',e=>{
 if(e.key!=='Enter')return;
 if(e.target.hasAttribute('data-answer')){e.preventDefault();const next=document.getElementById('answer-'+(Number(e.target.dataset.answer)+1));if(next)next.focus();else e.target.blur();}
 if(e.target.id==='custom'){e.preventDefault();app.querySelector('[data-action="add-category"]').click();}
 if(e.target.id==='join-code'){e.preventDefault();app.querySelector('[data-action="join"]').click();}
});
app.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b||b.disabled)return;const a=b.dataset.action,i=Number(b.dataset.index);
 if(['create','join','resume'].includes(a)&&!beforeOnline())return;
 if(a==='duel-search')return beginDuel();
 if(a==='duel-cancel')return duel.cancel();
 if(a==='duel-again')return SlowolotMatchBreak.leave(beginDuel);
 if(a==='duel-quit' && confirm('Poddać pojedynek? Rywal wygra tę grę.'))return run('duelQuit');
 if(a==='duel-block' && confirm('Zablokować tego rywala? Gra już Was nie dobierze na tych sesjach. Trwający pojedynek zakończy się poddaniem.')){await run('duelBlock');return;}
 if(a==='new-session'){try{client.resetSession();duel?.clear();duelNotice='';needsSession=false;savedCode='';createId=null;write(ROOM_KEY,'');write('slowolot:create-id',null);render();}catch(e){message(e.message);}return;}
 if(a==='create'){if(!createId){createId=crypto.randomUUID();write('slowolot:create-id',createId);}return run('create',{requestId:createId,name:nickname,config:{categories:selected,seconds,rounds,grace}});}
 if(a==='join')return run('join',{code:joinCode.trim().toUpperCase(),name:nickname});
 if(a==='resume')return run('get',{code:savedCode});
 if(a==='reset')return SlowolotMatchBreak.leave(()=>run('reset'));
 if(['start','stop'].includes(a))return run(a);
 if(a==='next')return run('next',{round:v.current.number,roundId:v.current.id});
 if(a==='end-match'&&confirm('Zakończyć mecz teraz? Bieżąca runda nie da punktów. Potem możecie od razu zacząć nowy mecz.'))return run('endMatch',{roundId:v.current.id});
 if(a==='exit-game'&&!confirm('Opuścić mecz? Niedokończona runda zostanie anulowana, a pozostali gracze będą mogli rozpocząć nowy mecz.'))return;
 if(a==='leave'||a==='exit-game')return exitToSetup();
 if(a==='home')return exitToSetup();
 if(a==='kick'){if(confirm('Usunąć tę osobę z pokoju?'))return run('kick',{playerId:b.dataset.player});return;}
 if(a==='copy'){const field=document.getElementById('room-code');field.focus();field.select();try{await navigator.clipboard.writeText(v.code);message('Kod skopiowany. Wyślij go znajomym.');}catch{message('Kod zaznaczony — przytrzymaj go i wybierz Kopiuj.');}return;}
 if(a==='pack'){selected=[...api.CATEGORY_PACKS[i].categories];render();return;}
 if(a==='remove-category'){selected.splice(i,1);render();return;}
 if(a==='category'){const c=api.CATEGORY_OPTIONS[i].name;if(selected.includes(c))selected=selected.filter(x=>x!==c);else if(selected.length<12)selected.push(c);else return message('Maksymalnie 12 kategorii.');render();return;}
 if(a==='add-category'){const c=document.getElementById('custom').value.trim();if(!c)return;if(selected.length>=12)return message('Maksymalnie 12 kategorii.');if(selected.some(v=>v.toLocaleLowerCase('pl')===c.toLocaleLowerCase('pl')))return message('Ta kategoria już jest na liście.');selected.push(c);render();}
});
SlowolotReview.bind(app,render,(action,playerId,index,accepted)=>{
 if(busy||v?.status!=='review')return;
 return run(action,{round:v.current.number,roundId:v.current.id,playerId,index,accepted});
});
async function init(){
 app.innerHTML=heading('SŁOWOLOT','Łączymy ekipę…','Za moment będzie można wybrać pokój.');
 try{const response=await fetch('server-config.json',{cache:'no-store'});const config=await response.json();
  if(!config.url||!config.publicKey){app.innerHTML=heading('SŁOWOLOT','Online jeszcze nie wystartowało.','Nowa gra przez internet czeka na uruchomienie. Możesz już grać bez internetu z nowymi kategoriami.')+'<section class="card empty-state"><div class="trophy">🎲</div><p>Solo lub do 6 osób przy jednym telefonie.</p><a class="btn primary" href="index.html">Graj bez internetu →</a></section>';return;}
  client=new SlowolotNet.ApiClient(config.url,config.publicKey,localStorage);
  if(duelPage){
   duel=SlowolotDuelSearch({initial:read('slowolot:duel-ticket',null),request:body=>client.request(body),
    save:entry=>write('slowolot:duel-ticket',entry),visible:()=>!document.hidden&&!leavingMenu,update:render,
    closed:(notice,status)=>{duelNotice=notice;if(status===401)authExpired();else render();},
    matched:code=>{savedCode=code;write(ROOM_KEY,code);if(!leavingMenu)run('get',{code});}
   });
  }
  ready=true;render();
  if(duel?.entry){duel.refresh();return;}
  if(savedCode&&acceptedRules)await run('get',{code:savedCode});
 }catch{app.innerHTML=heading('SŁOWOLOT','Nie udało się otworzyć gry.','Wróć do menu i spróbuj ponownie.')+'<a class="btn primary" href="index.html">Graj bez internetu →</a>';}
}
setInterval(()=>{updateHUD();if(performance.now()>nextPoll)poll();},250);
document.addEventListener('visibilitychange',()=>{if(!document.hidden){nextPoll=0;duel?.refresh();poll();flush();}});
window.addEventListener('online',()=>{nextPoll=0;poll();flush();});
window.addEventListener('pagehide',()=>{saveDraft();});
function clearMatch(){
 if(draftKey){try{localStorage.removeItem(draftKey);}catch{}}
 v=null;savedCode='';draftKey='';draft=[];dirty=false;revision=0;createId=null;
 write(ROOM_KEY,'');write('slowolot:create-id',null);duel?.clear();
}
async function leaveForMenu(){
 if(busy)throw new Error('Poczekaj na zakończenie bieżącej czynności i spróbuj ponownie.');
 if(!ready && (savedCode || read('slowolot:duel-ticket',null)))throw new Error('Poczekaj na połączenie z grą i spróbuj ponownie.');
 leavingMenu=true;busy=true;epoch++;clearTimeout(saveTimer);
 app.querySelectorAll('[data-action]').forEach(b=>b.disabled=true);
 try{
  let code=v?.code||savedCode;
  const ticket=duel?.entry;
  if(ticket){
   // Persist cancellation before stopping polling. A late match must be forfeited too.
   duel.clear();write('slowolot:duel-ticket',{...ticket,action:'duelCancel'});
   const result=await client.request({action:'duelCancel',ticket:ticket.ticket});
   if(result.state==='matched')code=result.code;
   else if(result.state!=='closed')throw new Error('Nie potwierdzono wyjścia z kolejki. Spróbuj ponownie.');
   write('slowolot:duel-ticket',null);
  }
  if(!code && duelPage){
   const pending=read('slowolot:duel-ticket',null);
   if(pending){const result=await client.request({action:'duelCancel',ticket:pending.ticket});if(result.state==='matched')code=result.code;else if(result.state!=='closed')throw new Error('Nie potwierdzono anulowania.');}
  }
  if(code){
   if(!client)throw new Error('Połącz się z internetem, aby zakończyć mecz.');
   try{await client.request({action:duelPage?'duelQuit':'leave',code});}
   catch(error){if(![401,403,404].includes(error.status))throw error;}
  }
  clearMatch();
 }catch(error){leavingMenu=false;throw error;}
 finally{busy=false;if(!leavingMenu)render();}
}
window.slowolotLeaveForMenu=()=>{
 if(exitPromise)return exitPromise;
 exitPromise=leaveForMenu().finally(()=>{exitPromise=null;});return exitPromise;
};
async function exitToSetup(){
 try{await window.slowolotLeaveForMenu();SlowolotMatchBreak.leave(()=>{leavingMenu=false;render();});}
 catch(error){message(error.message);render();}
}

SlowolotSupport.bind(()=>v);
init();
