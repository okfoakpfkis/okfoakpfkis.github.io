(function installReview(){
  'use strict';
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let screen='',roundKey='',position=0,entries=[],view=null,delta=0;
  let renderPage=()=>{};
  function transition(root,key){
    if(screen===key)return;
    screen=key;
    window.scrollTo(0,0);
    if(reducedMotion()||!root.animate)return;
    root.animate([{opacity:.35,transform:'translateY(11px)'},{opacity:1,transform:'none'}],{duration:280,easing:'cubic-bezier(.2,.8,.2,1)'});
    const accent=root.querySelector('.play-header em,.handoff .avatar,.room-code,.trophy');
    if(accent)accent.animate([{opacity:.2,transform:'translateY(8px) scale(.85) rotate(-5deg)'},{opacity:1,transform:'none'}],{duration:400,easing:'cubic-bezier(.2,.9,.3,1)'});
  }
  function canDecide(item){
    if(item.ballot)return item.ballot.phase==='open'?item.ballot.mine===null:item.ballot.phase==='tie'&&view.me===view.host;
    return view.reviewMode!=='vote'&&view.me===view.host&&item.check?.status==='unknown';
  }
  function nextChoice(){
    for(let d=1;d<=entries.length;d++){
      const i=(position+d)%entries.length;
      if(canDecide(entries[i]))return i;
    }
    return -1;
  }
  function go(i){
    if(!Number.isInteger(i)||i<0||i>=entries.length||i===position)return;
    delta=i>position?1:-1;
    position=i;
    renderPage();
    const page=document.querySelector('[data-review-page]');
    if(page&&page.animate&&!reducedMotion())page.animate([{opacity:.45,transform:`translateX(${delta*22}px)`},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
    document.querySelector('[data-review-reader]')?.focus({preventScroll:true});
  }
  function decisions(item,locked){
    const ballot=item.ballot;
    const isHost=view.me===view.host;
    const legacy=view.reviewMode!=='vote'&&isHost&&item.check?.source!=='rules'&&item.word;
    let prompt='',action='';
    if(legacy){prompt='Ocena gospodarza';action='judge';}
    else if(ballot?.phase==='open'){
      prompt=ballot.mine===null?'Czy uznajesz tę odpowiedź?':`Twój głos ${ballot.mine?'za uznaniem':'za odrzuceniem'}`;
      if(ballot.mine===null)action='vote';
    }else if(ballot?.phase==='tie'){
      prompt=isHost?'Remis. Jako gospodarz rozstrzygnij głosowanie.':'Remis. Czekamy na decyzję gospodarza.';
      if(isHost)action='tie';
    }
    const tally=ballot?`<p class="vote-tally">${ballot.phase==='open'?`Oddane głosy <strong>${ballot.cast} z ${ballot.total}</strong>`:`Za <strong>${ballot.yes}</strong> · Przeciw <strong>${ballot.no}</strong>`}</p>`:'';
    const attrs=`data-decision="${action}" data-owner="${escape(item.player.id)}" data-column="${item.column}" ${locked?'disabled':''}`;
    return `<div class="vote-panel">${tally}${prompt?`<p class="vote-question">${escape(prompt)}</p>`:''}${action?`<div class="vote-buttons"><button class="btn vote-yes" ${attrs} data-accept="yes">✓ Uznaj</button><button class="btn vote-no" ${attrs} data-accept="no">× Odrzuć</button></div>`:''}${legacy&&item.check?.source==='host'?`<button class="btn text" ${attrs} data-accept="auto">Przywróć ocenę słownika</button>`:''}</div>`;
  }
  function card(room,locked=false){
    view=room;
    const round=room.current;
    entries=room.config.categories.flatMap((category,column)=>room.players.map(player=>({
      category,column,player,word:round.answers[player.id]?.[column]||'',check:round.checks[player.id]?.[column],
      score:round.scores[player.id]?.[column]||0,ballot:round.ballots?.[player.id]?.[column]
    })));
    const key=[room.code,round.id,room.me].join('/');
    if(roundKey!==key){roundKey=key;position=Math.max(0,entries.findIndex(canDecide));}
    position=Math.min(position,entries.length-1);
    const item=entries[position],pending=item.check?.status==='unknown',todo=entries.filter(canDecide).length;
    const follow=nextChoice();
    const options=room.config.categories.map((c,i)=>`<option value="${i}" ${i===item.column?'selected':''}>${escape(c)}</option>`).join('');
    const next=(room.me===room.host||room.mode==='duel')&&!round.pending?`<button class="btn primary" data-action="next" ${locked?'disabled':''}>${round.number===room.config.rounds?'Pokaż zwycięzców 🏆':'Rozpocznij następną rundę →'}</button>`:'';
    return `<section class="card review-reader" data-review-reader tabindex="-1" aria-label="Przegląd odpowiedzi">
      <div class="review-toolbar"><label>Kategoria<select data-review-category>${options}</select></label><span class="round-letter" aria-label="Litera ${escape(round.letter)}">${escape(round.letter)}</span></div>
      <div class="answer-sheet" data-review-page><div class="answer-by"><span class="avatar">${escape(item.player.name[0])}</span><strong>${escape(item.player.name)}${item.player.id===room.me?' · Ty':''}</strong><b class="score s${item.score}">${pending?'Do oceny':`${item.score} pkt`}</b></div>
      <h2 class="answer-word">${escape(item.word)||'Brak odpowiedzi'}</h2><p class="answer-reason">${escape(item.check?.reason||'')}</p>${decisions(item,locked)}</div>
      <nav class="review-pager" aria-label="Wybór odpowiedzi"><button class="btn secondary" data-review-nav="prev" ${position===0?'disabled':''} aria-label="Poprzednia odpowiedź">← Wstecz</button>
      <span aria-live="polite">${position+1} z ${entries.length}</span><button class="btn secondary" data-review-nav="next" ${position===entries.length-1?'disabled':''} aria-label="Następna odpowiedź">Dalej →</button></nav>
      ${todo>0&&follow!==position?`<button class="btn text jump-vote" data-review-nav="open">Przejdź do głosowania (${todo}) →</button>`:''}
      ${next?`<div class="review-finish">${next}</div>`:''}</section>`;
  }
  function bind(root,render,decide){
    renderPage=render;
    root.addEventListener('click',event=>{
      const btn=event.target.closest('button');if(!btn||btn.disabled)return;
      const nav=btn.dataset.reviewNav;
      if(nav){go(nav==='open'?nextChoice():position+(nav==='next'?1:-1));return;}
      if(btn.dataset.decision){
        const value=btn.dataset.accept==='auto'?null:btn.dataset.accept==='yes';
        root.querySelectorAll('[data-decision]').forEach(b=>b.disabled=true);
        decide(btn.dataset.decision,btn.dataset.owner,Number(btn.dataset.column),value);
      }
      if(btn.dataset.tableStep){
        const table=btn.closest('[data-table-block]').querySelector('.scroll');
        const width=table.querySelector('thead th:nth-child(2)').getBoundingClientRect().width;
        table.scrollBy({left:Number(btn.dataset.tableStep)*width,behavior:reducedMotion()?'auto':'smooth'});
      }
    });
    root.addEventListener('change',event=>{
      if(event.target.matches('[data-review-category]'))go(Number(event.target.value)*view.players.length);
    });
    root.addEventListener('keydown',event=>{
      if(!event.target.closest('[data-review-reader]')||event.target.closest('select,input,textarea'))return;
      if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();go(position+(event.key==='ArrowRight'?1:-1));}
    });
    let gesture=null;
    root.addEventListener('touchstart',event=>{
      const target=event.target;
      if(event.touches.length!==1||!target.closest('[data-review-page]')||target.closest('button,select,input')){gesture=null;return;}
      const t=event.touches[0];gesture={id:t.identifier,x:t.clientX,y:t.clientY};
    },{passive:true});
    root.addEventListener('touchcancel',()=>{gesture=null;},{passive:true});
    root.addEventListener('touchend',event=>{
      if(!gesture)return;
      const t=Array.from(event.changedTouches).find(t=>t.identifier===gesture.id);
      const start=gesture;gesture=null;if(!t)return;
      const dx=t.clientX-start.x,dy=t.clientY-start.y;
      if(Math.abs(dx)>48&&Math.abs(dx)>Math.abs(dy)*1.6)go(position+(dx<0?1:-1));
    },{passive:true});
  }
  window.SlowolotReview={card,bind,transition};
})();
