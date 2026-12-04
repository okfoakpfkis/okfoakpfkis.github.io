'use strict';
globalThis.SlowolotSupport = (() => {
 const address='fuzje.kacpra@wp.pl';
 function bind(getRoom) {
  const dialog=document.getElementById('support-dialog');
  const form=document.getElementById('support-form');
  const player=document.getElementById('support-player');
  const status=document.getElementById('support-status');
  const kind=document.getElementById('support-kind');
  let code='';
  document.getElementById('support-open').addEventListener('click',()=>{
   const room=getRoom();
   code=room?.code || '';
   player.replaceChildren(new Option('Bez wskazywania osoby',''));
   for(const seat of room?.players || [])player.add(new Option(seat.name,seat.name));
   player.parentElement.hidden=!room;
   status.textContent='';
   dialog.showModal();kind.focus();
  });
  document.getElementById('support-close').addEventListener('click',()=>dialog.close());
  function draft(){
   const subject='Słowolot · '+kind.selectedOptions[0].textContent;
   const body=[form.elements.message.value.trim(),code?'Pokój: '+code:'',player.value?'Gracz: '+player.value:''].filter(Boolean).join('\n');
   return {subject,body};
  }
  form.addEventListener('submit',event=>{
   event.preventDefault();
   const {subject,body}=draft();
   location.href='mailto:'+address+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body);
   status.textContent='Wyślij wiadomość w poczcie. Możesz też skopiować treść i adres.';
  });
  document.getElementById('support-copy').addEventListener('click',async()=>{
   const {subject,body}=draft(),message=address+'\n'+subject+'\n\n'+body;
   try{await navigator.clipboard.writeText(message);status.textContent='Skopiowano treść i adres.';}
   catch{status.textContent=message;}
  });
 }
 return {bind};
})();
