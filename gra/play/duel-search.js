'use strict';
globalThis.SlowolotDuelSearch = function({initial,request,save,update,matched,closed,visible}) {
  let entry=initial?.ticket && ['duelStart','duelPoll','duelCancel'].includes(initial.action)?initial:null;
  let version=0,flight=-1,timer=null,notice='';
  function persist(value) {entry=value;save(value);}
  function schedule(ms) {
    clearTimeout(timer);
    if(entry && visible())timer=setTimeout(refresh,ms);
  }
  function clear() {++version;clearTimeout(timer);persist(null);notice='';}
  async function refresh() {
    if(!entry || flight===version || (!visible() && entry.action!=='duelCancel'))return;
    const current=version,sent=entry;
    flight=current;clearTimeout(timer);
    try {
      const result=await request({action:sent.action,ticket:sent.ticket,...(sent.action==='duelStart'?{name:sent.name}:{})});
      if(current!==version)return;
      if(result.state==='matched' && /^[A-Z2-9]{8}$/.test(result.code)) {
        // Save the room before discarding its lookup ticket in case the app closes here.
        matched(result.code);clear();return;
      }
      if(result.state==='closed') {
        clear();closed(sent.action==='duelCancel'?'Wyszukiwanie anulowane.':'Wyszukiwanie wygasło. Możesz poszukać jeszcze raz.');
        return;
      }
      if(result.state!=='waiting' || typeof result.ticket!=='string' || sent.action==='duelCancel')throw Error('Spróbuj ponownie.');
      if(entry.action!=='duelPoll'||entry.ticket!==result.ticket)persist({...entry,action:'duelPoll',ticket:result.ticket});
      const changed=notice!==''||sent.action==='duelStart';
      notice='';if(changed)update();schedule(1000);
    } catch(error) {
      if(current!==version)return;
      if(error.status===401 || error.status===400 || error.status===426 || error.status===429) {
        clear();closed(error.message,error.status);return;
      }
      notice=sent.action==='duelCancel'?'Ponawiamy anulowanie…':'Brak odpowiedzi serwera. Ponawiamy połączenie…';
      update();schedule(4500);
    } finally {if(current===version)flight=-1;}
  }
  function start(name) {
    if(entry)return;
    ++version;notice='';persist({ticket:crypto.randomUUID(),name,action:'duelStart'});
    update();refresh();
  }
  function cancel() {
    if(!entry || entry.action==='duelCancel')return;
    ++version;notice='';persist({...entry,action:'duelCancel'});update();refresh();
  }
  return {start,cancel,refresh,clear,get entry(){return entry;},get notice(){return notice;}};
};
