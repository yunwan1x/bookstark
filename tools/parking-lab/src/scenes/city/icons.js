const lines=[
['停车让行线','减速让行线','双白实线前必须先停稳再观察，双白虚线前先减速让行，必要时停车。'],
['禁止车辆停放线','禁止长时停放线','先看黄线是否沿路缘。实线段不能临停接人，虚线段也要核对其他限制，不能停车离开。'],
['导流线','黄色网状线','错过出口就顺路绕行，不能压过导流区。网格可以通过，但出口没有整车空间时应留在外面。'],
['可变导向车道线','潮汐车道线','白色锯齿提示路口去向可能变化。双黄虚线提示车道通行方向可能变化。两者都要核对当前指示。'],
['纵向减速标线','横向减速标线','两者都提醒减速。纵向菱形块看起来有空隙，不代表可以变道。另看旁边的分界线与标志。'],
['白色虚实线','黄色虚实线','白色分隔同向，黄色分隔对向。先看自己靠实线还是虚线。虚线侧仍须核对其他限制和来车。'],
['港湾式停靠站标线','专用车道线','港湾用来停靠，专用车道用来行驶。看路面文字、车型和适用时段，不能把公交站当接客区。'],
['车距确认标线','人行横道线','左图为折线式，另有半圆式。车距标线用于估计间距；横道前减速，遇行人正在通过时停车让行。'.replace('；','。')]
]
export function roadicon(i){
 const W='#fffefa',Y='#ffcc55',n=(k,cb)=>Array.from({length:k},(_,i)=>cb(i)).join('')
 const line=(d,w=2,c=W,dash='')=>'<path fill="none" stroke="'+c+'" stroke-width="'+w+'" stroke-dasharray="'+(dash||'none')+'" d="'+d+'"/>'
 const txt=(t,x,y,size=14)=>'<text x="'+x+'" y="'+y+'" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="'+size+'" fill="#fff">'+t+'</text>'
 const arr=(x,y,a=0)=>'<g transform="translate('+x+' '+y+') rotate('+a+')"><path fill="white" d="M-2 14V-4H-7L0 -15 7 -4H2V14Z"/></g>'
 let svg='<rect width="190" height="100" fill="#3d4b58"/>'
 const side=line('M47 0V100 M143 0V100',1.6,'#ced7d6')
 if(i<2)svg+=line('M0 16 H190',1.5,'#adb8c3','11 7')+line('M47 35V100 M143 35V100',2)+line('M47 35H143 M47 42H143',3.8,W,i?'11 6':'')+(i?line('M78 56H112L95 86Z',3):txt('停',95,83,31))
 if(i===2||i===3)svg+='<rect x="137" width="53" height="100" fill="#7f908f"/>'+line('M136 0V100',5,Y,i===3?'14 9':'')+line('M53 0V100',2,W,'11 8')+arr(94,52)+txt('路缘',164,54,13)
 if(i===4)svg+=line('M45 0L95 93 145 0',3)+n(5,j=>line('M'+(53+j*8)+' 0L95 '+(78-j*15)+' '+(137-j*8)+' 0',4))+arr(39,66,-22)+arr(151,66,22)
 if(i===5)svg+='<svg x="42" y="10" width="106" height="80" overflow="hidden">'+n(11,j=>line('M'+(j*20-90)+' 0l80 80 M'+(j*20-90)+' 80l80 -80',2,Y))+line('M1 1H105V79H1Z',3,Y)+'</svg>'
 if(i===6)svg+=side+n(6,j=>line('M47 '+(j*17)+'l13 10 M143 '+(j*17)+'l-13 10',3))
 if(i===7)svg+=line('M44 0V100 M50 0V100 M140 0V100 M146 0V100',2.5,Y,'14 8')+arr(95,50)
 if(i===8)svg+=side+n(5,j=>'<path fill="white" d="M52 '+(j*20)+'l7 6v11l-7 -6Z M138 '+(j*20)+'l-7 6v11l7 -6Z"/>')
 if(i===9)svg+=side+n(3,j=>line('M50 '+(14+24*j)+'h91 M50 '+(21+24*j)+'h91',4,W,'13 6'))
 if(i===10||i===11)svg+=line('M92 0V100',3,i===10?W:Y,'14 7')+line('M99 0V100',3,i===10?W:Y)+arr(57,48,i===11?180:0)+arr(133,48)
 if(i===12)svg+=line('M38 0V100 M102 0V8L150 23V76L102 92V100',2)+line('M102 7V92',2,W,'8 6')+arr(69,50)+txt('公',126,42)+txt('交',126,58)+txt('站',126,74)
 if(i===13)svg+=line('M41 0V100 M151 0V100',2)+line('M86 0V100',3,W,'25 7')+arr(62,49)+n(4,j=>txt('公交专用'[j],118,25+j*21,18))
 if(i===14)svg+=side+line('M54 76L95 11 136 76 M54 96L95 31 136 96',5)
 if(i===15)svg+=line('M12 0V25 M12 74V100 M178 0V25 M178 74V100',2)+n(12,j=>line('M'+(19+j*14)+' 30V70',8))
 return '<svg viewBox="0 0 190 100" role="img" aria-label="'+lines[i>>1][i%2]+'">'+svg+'</svg>'
}
