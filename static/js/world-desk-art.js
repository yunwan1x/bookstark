// Inline, self-contained cover prints. The same cover can appear in both the rack and the reader.
const paper = '#fff0c4', sun = '#ffce61', coral = '#f76443', navy = '#103a46', pine = '#095357';
const path = (d, color) => `<path fill="${color}" d="${d}"/>`;
const box = (x, y, w, h, color, r=0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}"/>`;
const disc = (x,y,r,color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
const group = (t, shapes) => `<g transform="${t}">${shapes}</g>`;
const repeat = (n, fn) => Array.from({length:n},(_,i)=>fn(i)).join('');
const star = (x,y,s) => group(`translate(${x} ${y}) scale(${s})`, path('M0-10 2-2 9 0 2 2 0 10-2 2-9 0-2-2Z',paper));
const birds = (x,y,s,c) => group(`translate(${x} ${y}) scale(${s})`,path('M0 0Q9-1 14 4Q20-3 31-3Q20 1 14 10Q10 4 0 0M23 13Q29 11 33 15Q38 10 46 11Q39 13 33 19Z',c));
const peaks = (y,c) => group(`translate(0 ${y})`,path('M0 0 33-20 68-10 104-29 135-20 151-8 172-12 193 0 223-14 244-9 264-23 300-30V14H0Z',c));
const glints = (x,y,c) => repeat(12,i => box(x+(i*31%42)-21,y+5*i,9+(i*11%25),i%4===0?3:1.5,c));
const sprig = (x,y,r,s,c1,c2) => group(`translate(${x} ${y}) rotate(${r}) scale(${s})`,
  path('M-2 0 0-99 3 0Z',c1) + repeat(6,i=>group(`translate(0 ${-10-i*11}) scale(${i%2?1:-1} 1)`,
    path('M0 0Q-2-21 24-31Q24-10 0 0',i%2?c1:c2)))+path('M0-76Q-16-89 0-112Q16-89 0-76',c2));

// Morning local train along the headland.
function coast() {
  return box(0,0,300,200,'#6bcbd8') +
    box(0,44,300,32,'#92d9d4') + box(0,76,300,38,'#c1e6d2') +
    disc(213,59,37,'#ffe295') +
    path('M0 50H31V41H48V35H72V45H87V50H113V53H0M131 26H154V21H171V27H185V30H131M229 63H255V56H268V52H288V58H300V66H229',paper) +
    birds(126,42,.92,navy) +
    peaks(107,'#559ba6') +
    path('M173 113L196 103 215 101 227 91H248L262 78 281 83 300 74V121H173Z','#237580') +
    box(0,112,300,88,'#129fa6') + box(0,112,300,4,'#7ce1cc') +
    glints(210,116,'#a1edd9') + glints(252,124,paper) +
    path('M300 140H279V134H289V128H300M263 184H236L221 171 207 179H198L178 192 165 200H300V161H278Z','#135561') +
    path('M0 26 25 55V46L56 69V62L79 84 98 89 130 113 149 130H0Z','#17716d') +
    path('M0 66 29 76 59 100 113 110 168 154 187 165 163 178 157 200H0Z','#7ead59') +
    path('M3 200 114 129 149 127 147 148 105 200Z','#573d31') +
    repeat(6,i => path(`M${122-i*18} ${139+i*10}l${27+i*11} -3 -2 5 -${30+i*11} 3Z`,'#cc8551')) +
    path('M8 200 128 127H131L20 200M86 200 142 127H146L96 200Z',paper) +
    // Dark green windows, cream stripe, orange enamel face.
    path('M82 92 115 67 173 71 175 137 112 151 82 128Z',navy) +
    path('M82 92 121 71 112 144 82 126Z','#c6492a') +
    path('M82 108 115 110 115 122 82 114Z','#f7b055') +
    box(110,70,65,72,coral,6) + box(110,94,65,26,paper) +
    box(116,83,53,29,navy,3) + box(119,87,47,19,'#1d7074',1) +
    path('M119 87H136L120 104H119ZM155 87H165L146 106H138Z','#6bcbd8') +
    box(141,84,4,27,navy) + box(131,73,22,7,navy,2) +
    path('M80 93 110 66 118 63H164L179 71H111L80 97Z',navy) +
    path('M84 98 91 93V107H84ZM94 91 106 83V108H94Z',navy) +
    disc(120,128,4,paper) + disc(165,128,4,paper) + box(131,125,23,5,'#aa3826') +
    box(130,139,25,8,navy,1) +
    path('M44 127V36H48V125ZM32 41H64V45H32ZM0 16 44 40V42L0 19ZM48 40 97 87 96 88 46 42Z','#234543') +
    path('M0 115 16 101 23 112 36 105 48 121 58 118 74 135 51 158 21 164 0 182Z',pine) +
    sprig(24,168,24,.65,'#3e8c50','#79b84d') + sprig(303,224,-34,.76,pine,'#47915c') +
    repeat(5,i=>disc(5+i*10,134+(i%3)*5,3,sun));
}

// The red page marker remains visible even at thumbnail scale.
function reader() {
  return box(0,0,300,200,'#0d4350') +
    disc(153,106,131,'#0f5558') + disc(153,106,100,'#16716b') +
    disc(153,106,77,'#249083') +
    sprig(40,201,-15,1.12,'#178179','#339b7e') + sprig(249,200,23,1.32,'#2f8975','#60b889') +
    sprig(273,210,-23,.86,'#134e59','#1c6460') +
    star(42,40,1.2) + star(61,69,.72) + star(236,24,.7) + star(256,49,1.1) +
    group('rotate(-9 152 100)',
      box(90,27,126,163,'#0a3541',10) +
      box(86,19,126,164,'#76b3a1',10) + box(86,15,126,164,navy,10) +
      box(95,24,108,137,paper,4) + box(132,166,35,6,'#367776',3) +
      box(106,37,86,52,'#94ddce') + disc(159,56,12,'#f79049') +
      path('M106 57 125 69 140 62 160 78 192 55V89H106Z','#328887') +
      path('M106 81 133 71 149 85 169 71 192 77V89H106Z',pine) +
      box(106,99,56,6,navy) +
      repeat(5,i=>box(106,112+i*8,[84,77,83,72,46][i],3,i===2?coral:'#729185')) +
      path('M168 15V76L180 67 192 76V15Z',coral) + box(168,15,24,9,'#d94729') +
      disc(180,38,4,paper)) +
    sprig(44,227,33,.87,pine,'#3d9670') + star(211,143,1.3);
}

function harbor() {
  return box(0,0,300,200,'#ef6a56') + box(0,42,300,71,'#fb945d') +
    box(0,78,300,39,'#ffae61') + disc(182,74,48,'#ffe28c') +
    path('M0 34H23V30H51V36H64V40H0M130 58H174V61H130M201 45H229V39H272V46H286V49H201','#ffd083') +
    birds(94,28,.9,'#683f54') + peaks(111,'#be5663') +
    path('M0 90 25 82 29 98 49 92 78 110H232L253 87 269 84 281 67 300 61V122H0Z','#714461') +
    box(0,114,300,86,'#475379') + box(0,114,300,4,'#db7b70') +
    glints(189,117,'#ffaa6b') + glints(207,126,'#ffe087') + glints(23,132,'#8c80a0') +
    path('M170 199H125L95 188 65 185 44 158H206Z','#313757') +
    path('M62 157 59 88 62 87 64 157M106 50H110V129H106ZM110 52 161 127 158 127 108 53M108 69 64 123 62 122 106 70Z','#252e4b') +
    path('M110 53 138 61 110 68Z',coral) + box(92,103,55,36,paper) +
    box(84,97,67,8,'#2a3351') + box(97,110,27,14,'#307380') +
    box(130,110,12,14,'#307380') + box(109,110,3,14,paper) +
    path('M43 133H142L196 120 169 157H65Z','#102f47') +
    path('M51 142H145L186 133 180 141 143 148H57Z','#26aa99') +
    path('M39 130H142L198 118V124L142 136H42Z','#f7d49e') +
    disc(86,141,10,'#152a45') + disc(86,141,5,'#26aa99') +
    box(69,161,102,3,'#9f7385') + box(97,169,60,3,'#5c93a5') +
    path('M218 158 300 142V157L218 170ZM234 123H244V200H234ZM280 109H291V200H280Z','#202f4f') +
    box(233,123,12,4,sun) + box(279,109,13,4,sun) +
    path('M0 172 42 160 84 178 105 200H0M245 200 300 167V200Z','#1d2844');
}

function radio() {
  return box(0,0,300,200,'#88d3ba') + disc(150,135,113,'#cce3a6') +
    disc(150,135,91,'#f2d585') + box(0,158,300,42,'#56967b') +
    box(0,171,300,29,'#347766') + sprig(12,176,8,1.37,'#0d625f','#2c9275') +
    sprig(286,183,-8,1,pine,'#479261') +
    path('M41 174 68 151H269L237 179H41Z','#175950') +
    path('M103 75 53 21 56 18 109 74Z',navy) + disc(55,20,5,navy) +
    box(101,41,98,47,navy,9)+ box(111,49,78,23,'#f6d486',3) +
    box(66,147,19,22,navy,3) + box(215,147,19,22,navy,3) +
    box(46,64,208,99,'#773929',11) + box(46,58,208,98,'#e96935',11) +
    box(51,61,198,91,'#fc9d43',9) + box(57,67,186,79,'#b64927',8) +
    box(61,71,76,70,'#522e28',6) +
    repeat(10,i=>box(65+i*7,74,3,64,'#db7636',1)) +
    repeat(9,i=>box(63,75+i*7,71,2,'#ffb853')) +
    box(144,71,95,35,navy,4) + box(151,95,82,2,paper) +
    repeat(16,i=>box(152+i*5,82,2,i%3===0?10:6,'#8bd3b4')) +
    box(201,75,3,26,coral) +
    repeat(2,i=>disc(161+i*61,126,16,'#713829')+disc(161+i*61,123,14,sun)+disc(161+i*61,123,10,paper)+box(160+i*61,111,3,9,'#8c4426')) +
    box(181,113,21,21,pine,4) + path('M188 118 197 123 188 128Z',paper) +
    path('M223 48V18L249 12V40H244V23L228 27V48Z',pine) +
    disc(219,47,8,pine) + disc(240,40,8,pine) + star(93,23,.8);
}

function prints() {
  return box(0,0,300,200,'#764c68') + disc(149,99,133,'#925777') + disc(149,99,107,'#c77477') +
    sprig(33,187,-9,1.45,'#3e445c','#39596c') + sprig(290,178,-25,1.26,'#314259','#546380') +
    group('rotate(-14 107 98)',box(46,32,123,153,'#52374f',2)+box(43,27,123,151,paper,2)+
      box(51,36,106,112,'#64c3c1')+disc(89,66,17,'#ffe78d') +
      path('M51 69 75 83 97 78 132 106 157 99V148H51Z','#378d96') +
      path('M51 112 76 99 113 117 157 112V148H51Z',navy) + box(51,128,106,20,'#148285')+
      box(65,130,31,2,paper)+box(72,136,40,2,paper)) +
    group('rotate(11 179 97)',box(114,27,132,151,'#583A4a',2)+box(110,21,132,150,paper,2)+
      box(119,30,114,111,'#fc8560')+box(119,66,114,75,'#ffab59')+
      disc(191,84,26,'#ffe8a5') + birds(139,44,.8,'#614160') +
      path('M119 79 137 87 148 77 167 98H207L233 80V141H119Z','#9b5363')+
      box(119,100,114,41,'#5c5574')+
      repeat(6,i=>box(174+i%2*8,102+i*6,28-i*2,3,i%2?'#fca25c':'#ffd187')) +
      path('M119 123 161 114 172 140H119ZM220 138 233 126V141H220Z','#243c57') +
      path('M135 124 139 87H150L154 124Z',paper)+box(137,79,15,10,navy)+box(141,81,7,6,sun)+
      path('M133 79 145 70 157 79ZM137 102H152V109H136Z',coral) +
      box(162,9,34,21,'#db9945',2) + box(161,7,34,18,sun,2)) +
    sprig(58,219,42,.92,pine,'#429476')+star(259,43,1.2)+star(274,62,.66)+star(37,31,.8);
}
const covers = {a1:coast(), a2:reader(), a3:harbor(), a4:radio(), a5:prints()};
export const coverArt = id => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200" width="300" height="200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${Object.hasOwn(covers,id)?covers[id]:covers.a2}</svg>`;
