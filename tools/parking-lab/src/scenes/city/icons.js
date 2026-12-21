import {byKey} from './route.js'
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
 if(i===16)svg+=line('M35 0V100 M156 0V100',3.4)+arr(95,50)
 if(i===17)svg+=line('M36 0V100 M98 0V100 M98 7H143V93H98 M98 50H143',2.4)+arr(66,53)+txt('P',121,38,22)+txt('P',121,81,22)
 if(i===18||i===24){
   svg+=side+line('M60 21L85 80 M60 80L85 21',5,Y)
   svg+=line(i===18?'M105 80V46L129 22 M114 23L129 22L128 37':'M130 80V32C130 15 104 15 104 32V60 M95 48L104 60L114 48',4.7,Y)
 }
 if(i===19)svg+=side+line('M48 17H142 M48 23H142',3)+txt('停',95,78,42)
 if(i===20)svg+=side+n(7,j=>line('M'+(52+14*j)+' 8v24',7))+line('M48 45H142',5)+arr(95,76)
 if([21,25,26,27,31,36].includes(i)){
   const opposite=i===25||i===36
   svg+=line('M24 0V100 M166 0V100',2)
   if(i===25)svg+=line('M92 0V100 M98 0V100',3,Y)
   else svg+=line('M95 0V100',3,opposite?Y:W,i===21||i===36?'15 12':i===26?'6 6':'')
   svg+=arr(60,51,opposite?180:0)
   svg+=i===26||i===27?line('M122 69V51Q122 37 145 37 M136 29L145 37L136 45',5):arr(130,51)
 }
 if(i===22)svg+=side+line('M95 14L114 50L95 86L76 50Z',4)
 if(i===23||i===39){
   if(i===23)svg+=line('M0 23H190 M0 71H190',2.5,W,'10 10')+n(11,j=>line('M'+(5+17*j)+' 77v22',8))+arr(39,47,90)
   else svg+='<g transform="translate(95 45) scale(1.83) translate(-95 -47)">'
   svg+='<circle cx="76" cy="53" r="11" fill="none" stroke="white" stroke-width="3"/><circle cx="114" cy="53" r="11" fill="none" stroke="white" stroke-width="3"/>'+line('M76 53L86 38H108L95 53H76 M95 53L84 32H91H78 M114 53L104 29H113',3)
   if(i===39)svg+='</g>'
 }
 if(i===28)svg+=line('M17 0V100 M69 0V100 M121 0V100 M173 0V100',2)+arr(95,51)+line('M50 72V42H30 M40 32L30 42L40 52 M140 72V42H160 M150 32L160 42L150 52',5)
 if(i===29)svg+=line('M63 68L36 21',2.5,Y,'5 4')+line('M128 68L101 21',2.5,W,'5 4')+line('M36 21H101 M63 90H128',4)+line('M95 62L80 37H62 M71 29L62 37L71 45',4)+n(9,j=>line('M'+(48+j*11)+' 72v10',5))
 if(i===30)svg+=line('M23 100Q23 13 157 13 M79 100Q79 60 157 60',2.6,W,'8 6')+arr(100,43,74)
 if(i===32)svg+=side+n(3,j=>'<path fill="white" d="M'+(52+30*j)+' 68l13-40 13 40Z"/>')
 if(i===33)svg+=line('M61 0L95 89L129 0',2.4,Y)+n(4,j=>line('M'+(66+6*j)+' '+(12+j*17)+'l'+(58-12*j)+' 0',2,Y))+'<rect x="82" y="0" width="26" height="15" fill="#111a24"/>'
 if(i===34)svg+=line('M33 0V100 M154 100V71L181 0 M90 0V100',2)+line('M154 0V70',5,W,'15 9')+arr(119,71)+arr(150,37,20)
 if(i===35)svg+=line('M26 100V86L74 20V0 M143 100V0',3)+arr(107,48)
 if(i===37)svg+='<rect x="105" width="40" height="100" fill="#1c242d"/>'+n(6,j=>line('M105 '+(17+j*19)+'l40-23',9,Y))+arr(66,50)
 if(i===38)svg+='<circle cx="95" cy="50" r="25" fill="none" stroke="white" stroke-width="3"/><circle cx="95" cy="50" r="13" fill="none" stroke="white" stroke-width="3"/>'+arr(145,50)+arr(45,50,180)
 return '<svg viewBox="0 0 190 100" role="img" aria-label="'+byKey['M'+i].name+'">'+svg+'</svg>'
}
