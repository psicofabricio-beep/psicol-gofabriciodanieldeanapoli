(() => {
  const cfg = window.AGENDA_CONFIG;
  const $ = (id) => document.getElementById(id);
  const today = new Date(); today.setHours(0,0,0,0);
  let view = new Date(today.getFullYear(), today.getMonth(), 1);
  let selectedDate = null, selectedTime = null;

  const key = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const parseKey = s => { const [y,m,d]=s.split('-').map(Number); return new Date(y,m-1,d); };
  const maxDate = new Date(today); maxDate.setDate(maxDate.getDate()+cfg.maxAdvanceDays);
  const isDateAllowed = d => {
    const k=key(d);
    return d>=today && d<=maxDate && cfg.workingDays.includes(d.getDay()) && !cfg.blockedDates.includes(k);
  };
  const availableSlots = d => {
    if (!isDateAllowed(d)) return [];
    const k=key(d), blocked=cfg.unavailableSlots[k]||[];
    return cfg.slots.filter(t => !blocked.includes(t) && (k!==key(today) || (()=>{const [h,m]=t.split(':').map(Number);const dt=new Date();dt.setHours(h,m,0,0);return dt>new Date();})()));
  };
  function render() {
    $('monthLabel').textContent = view.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
    $('prevMonth').disabled = view.getFullYear()===today.getFullYear() && view.getMonth()===today.getMonth();
    $('prevMonth').style.opacity=$('prevMonth').disabled?'.35':'1';
    const first=new Date(view.getFullYear(),view.getMonth(),1), offset=first.getDay(), count=new Date(view.getFullYear(),view.getMonth()+1,0).getDate();
    const grid=$('calendarDays'); grid.innerHTML='';
    for(let i=0;i<offset;i++){const blank=document.createElement('span');grid.append(blank);}
    for(let n=1;n<=count;n++){
      const d=new Date(view.getFullYear(),view.getMonth(),n), slots=availableSlots(d);
      const b=document.createElement('button'); b.type='button'; b.className='day'; b.textContent=n;
      const allowed=slots.length>0;
      b.disabled=!allowed;
      if(allowed)b.classList.add('available');
      if(selectedDate && key(d)===key(selectedDate))b.classList.add('selected');
      b.setAttribute('aria-label',`${n} de ${view.toLocaleDateString('pt-BR',{month:'long'})}${allowed?', disponível':', indisponível'}`);
      b.addEventListener('click',()=>{selectedDate=d;selectedTime=null;render();renderSlots();$('toStep3').disabled=true;});
      grid.append(b);
    }
    $('nextMonth').disabled = view.getFullYear()===maxDate.getFullYear() && view.getMonth()===maxDate.getMonth();
    $('nextMonth').style.opacity=$('nextMonth').disabled?'.35':'1';
  }
  function renderSlots(){
    const box=$('timeSlots'); box.innerHTML='';
    if(!selectedDate){$('selectedDateLabel').textContent='Selecione uma data';$('slotsHint').textContent='';box.innerHTML='<p class="empty-state">Escolha um dia destacado no calendário para ver os horários.</p>';return;}
    $('selectedDateLabel').textContent=selectedDate.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'});
    const slots=availableSlots(selectedDate); $('slotsHint').textContent=`${slots.length} ${slots.length===1?'horário':'horários'}`;
    if(!slots.length){box.innerHTML='<p class="empty-state">Não há horários disponíveis nesta data.</p>';return;}
    slots.forEach(t=>{const b=document.createElement('button');b.type='button';b.className='slot';b.textContent=t;if(t===selectedTime)b.classList.add('selected');b.addEventListener('click',()=>{selectedTime=t;renderSlots();$('toStep3').disabled=false;});box.append(b);});
  }
  $('prevMonth').addEventListener('click',()=>{if(view>new Date(today.getFullYear(),today.getMonth(),1)){view=new Date(view.getFullYear(),view.getMonth()-1,1);render();}});
  $('nextMonth').addEventListener('click',()=>{if(view<new Date(maxDate.getFullYear(),maxDate.getMonth(),1)){view=new Date(view.getFullYear(),view.getMonth()+1,1);render();}});
  window.AgendaCalendar={getSelection:()=>({date:selectedDate?key(selectedDate):null,time:selectedTime,dateLabel:selectedDate?.toLocaleDateString('pt-BR',{weekday:'long',day:'2-digit',month:'long',year:'numeric'})}),render};
  render();renderSlots();
})();
