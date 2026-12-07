(() => {
  const $=id=>document.getElementById(id), form=$('bookingForm');
  let step=1;
  const state={mode:null};
  function showStep(n){
    step=n;
    document.querySelectorAll('.step-panel').forEach(p=>p.classList.toggle('active',Number(p.dataset.step)===n));
    document.querySelectorAll('[data-step-indicator]').forEach(el=>{const s=Number(el.dataset.stepIndicator);el.classList.toggle('active',s===n);el.classList.toggle('done',s<n);});
    if(n===3) updateSummary();
    document.querySelector('.booking-card').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function updateSummary(){
    const s=window.AgendaCalendar.getSelection();
    $('bookingSummary').innerHTML=`<span class="summary-icon">♡</span><div><strong>${state.mode} · ${s.time}</strong><small>${s.dateLabel||''}</small></div>`;
  }
  document.querySelectorAll('input[name="mode"]').forEach(r=>r.addEventListener('change',()=>{$('toStep2').disabled=false;state.mode=r.value;}));
  $('toStep2').addEventListener('click',()=>{if(state.mode)showStep(2);});
  $('toStep3').addEventListener('click',()=>{const s=window.AgendaCalendar.getSelection();if(s.date&&s.time)showStep(3);});
  document.querySelectorAll('[data-back]').forEach(b=>b.addEventListener('click',()=>showStep(Number(b.dataset.back))));
  $('phone').addEventListener('input',e=>{
    let v=e.target.value.replace(/\D/g,'').slice(0,11);
    if(v.length>10)v=v.replace(/^(\d{2})(\d{5})(\d{0,4}).*/,'($1) $2-$3');
    else if(v.length>6)v=v.replace(/^(\d{2})(\d{4})(\d{0,4}).*/,'($1) $2-$3');
    else if(v.length>2)v=v.replace(/^(\d{2})(\d{0,5})/,'($1) $2');
    e.target.value=v;
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();$('formError').textContent='';
    const name=$('patientName').value.trim(), phone=$('phone').value.replace(/\D/g,''), email=$('email').value.trim(), consent=$('consent').checked, selection=window.AgendaCalendar.getSelection();
    if(!name||phone.length<10||!consent||!selection.date||!selection.time){$('formError').textContent='Confira seu nome, telefone, autorização e horário selecionado.';return;}
    if(email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){$('formError').textContent='Confira o endereço de e-mail informado.';return;}
    const date=selection.date.split('-').reverse().join('/');
    const msg=[
      `Olá! Gostaria de solicitar um agendamento de psicoterapia.`,
      `Nome: ${name}`,
      `Telefone: ${$('phone').value}`,
      email?`E-mail: ${email}`:null,
      `Modalidade: ${state.mode}`,
      `Data: ${date}`,
      `Horário: ${selection.time}`,
      $('message').value.trim()?`Observação: ${$('message').value.trim()}`:null,
      `Estou ciente de que o horário depende de confirmação.`
    ].filter(Boolean).join('\n');
    const number=window.AGENDA_CONFIG.whatsapp.replace(/\D/g,'');
    if(!number || number==='5544000000000'){
      $('formError').textContent='O WhatsApp profissional ainda não foi configurado. Atualize o número em js/config.js.';
      return;
    }
    // Registro local apenas neste navegador; não substitui uma agenda compartilhada.
    try{
      const records=JSON.parse(localStorage.getItem('psychotherapy_booking_requests')||'[]');
      records.push({createdAt:new Date().toISOString(),name,phone,email,mode:state.mode,date:selection.date,time:selection.time,status:'solicitado'});
      localStorage.setItem('psychotherapy_booking_requests',JSON.stringify(records));
    }catch(err){/* armazenamento local pode estar indisponível */}
    window.open(`https://wa.me/${number}?text=${encodeURIComponent(msg)}`,'_blank','noopener');
  });
})();
