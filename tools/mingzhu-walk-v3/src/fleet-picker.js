// Inserted in createGameplay. Use the same roof stations as the 3D body.
function chooseVehicle(){
  if(streetPreset){showToast('停好街区车辆后可切换自用座驾');return}
  const dialog=document.createElement('dialog');
  dialog.id='fleet-picker';dialog.setAttribute('aria-labelledby','fleet-name');
  const list=CAR_PRESETS.map((p,i)=>{
    const model=p.form||p.id;
    const tall=p.id==='suv',sport=p.id==='sport';
    const [h,front,back,end]=roofs[model]??(tall?[1.72,.37,-1.46,-2.04]:sport?[1.26,.03,-.72,-1.6]:[1.44,.3,-.78,-1.48]);
    const color='#'+p.color.toString(16).padStart(6,'0');
    const y=54-Math.round(20*h),x=57-Math.round(front*20),z=57-Math.round(back*20),rear=57-Math.round(end*20),s=tall?32:sport?38:35;
    const bed=model==='pickup',van=model==='panel',trail=model==='trail',camp=model==='camper';
    const line=van?64:rear-4;
    const kit=camp||trail?'<rect x="43" y="'+(y-5)+'" width="48" height="5" rx="2" fill="#607179"/>':'';
    return '<button type="button" data-model="'+model+'" aria-pressed="'+(i===carIndex)+'">'+
      '<svg viewBox="0 0 114 62" aria-hidden="true">'+kit+
      '<path fill="'+color+'" stroke="#162d3b" stroke-width="1.4" d="M7 48L9 '+(s+6)+'Q11 '+(s+2)+' 34 '+s+'L'+x+' '+y+'H'+z+'L'+rear+' '+s+
      (bed?'H105':'L103 '+(s+1))+'L106 49Q105 54 99 54H13Z"/>'+
      '<path fill="#19313e" d="M38 '+s+'L'+(x+2)+' '+(y+3)+'H'+(Math.min(line,z)-1)+'L'+line+' '+s+'Z"/>'+
      '<path stroke="'+color+'" stroke-width="2.5" d="M58 '+(y+2)+'V'+s+'"/>'+
      '<path stroke="#ffefba" stroke-width="3.1" d="M10 44h10"/>'+
      [27,87].map(k=>'<circle cx="'+k+'" cy="51" r="9" fill="#172c35"/><circle cx="'+k+'" cy="51" r="4" fill="#b5cbcb"/>').join('')+
      '</svg><span>'+titles[model]+'<small>'+p.plate+'</small></span></button>';
  });
  dialog.innerHTML='<header><div><strong id="fleet-name">选择座驾</strong><span>'+list.length+' 款可驾驶</span></div><button type="button" aria-label="关闭车型列表">×</button></header><div class="fleet-grid">'+list.join('')+'</div>';
  const cards=[...dialog.querySelectorAll('[data-model]')];
  dialog.querySelector('header button').onclick=()=>dialog.close();
  cards.forEach((card,i)=>card.onclick=()=>{dialog.close();if(i!==carIndex)applyCarPreset(i,true)});
  dialog.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();dialog.close();return}
    const n=cards.indexOf(document.activeElement);
    const columns=cards.filter(c=>c.offsetTop===cards[0].offsetTop).length;
    const delta=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns})[e.key];
    if(delta&&n>=0){e.preventDefault();cards[(n+delta+cards.length)%cards.length].focus()}
  });
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);dialog.showModal();cards[carIndex].focus();
}
document.getElementById('carPreset')?.addEventListener('click',chooseVehicle);
