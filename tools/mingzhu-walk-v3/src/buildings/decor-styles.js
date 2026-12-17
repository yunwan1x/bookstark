import {city} from '../core/city-kit.js';

// A block biases the style. A household chooses compatible pieces for the
// entire flat. All choices have independent keys, including the metalwork.
const floor={oak:'wood_floor_deck',stone:'marble_01',resin:'concrete_wall_004',tile:'floor_tiles_06'};
const rows=[
 // look, palette (carcass, trim, wall, two accents, linen, floor), palette of parts
 ['北欧浅木','bc9365 e5e6dd faf9f2 527981 b96b46 dacbad e0c6a2','oak','shelf reeds','cone globe','stripe woven','round open','slab frame','linen slats','leaf hill','dark nickel',[0,1]],
 ['日式原木','b38e65 e4d8c2 f8efdd 82785b 68785b c9b792 dabc90','oak','screen reeds','paper drum','woven plain','low round','slat slab','slats plain','hill leaf','dark bronze',[0,3]],
 ['现代简约','776a5c c2c6c2 f3f4f1 455962 675c56 b9b8b0 f6f6f5','tile','line stone','bar cone','plain stripe','open stone','flush slab','linen plain','form hill','dark nickel',[0,2]],
 ['法式轻雅','ae8663 ebd9c7 fff8f2 78918a a47772 e8ccaf e4bd8e','oak','salon panels','globe drum','border oval','stone round','frame shaker','flute linen','bloom leaf','brass bronze',[1,0]],
 ['新中式','734732 dbc8a7 f6efdb 4c746e 904231 cbc09d ab7951','oak','lattice screen','paper bar','border plain','low open','slat frame','slats plain','hill leaf','bronze dark',[3,0]],
 ['中古复古','835133 e3c7a4 fbf0d9 996030 637447 d8ae66 c09164','oak','timber shelf','saucer globe','woven stripe','round low','slat slab','slats linen','form bloom','brass dark',[2,3]],
 ['工业阁楼','885635 bab7ac e4e0d5 484f52 994b30 c19f78 d4cfbf','resin','brick loft','cage cone','stripe plain','open low','slab flush','plain slats','form hill','dark nickel',[3,2]],
 ['奶油侘寂','c6a078 f2e6d5 fff7e9 b38c69 ab7455 e2c7a9 fff2db','stone','arch plaster','paper drum','oval plain','round stone','flush slab','linen flute','hill form','bronze nickel',[0,1]],
 ['乡村田园','a67650 cdceb7 fff5df 7b8356 a66554 ead9af ddb58b','oak','bead panels','drum cone','border woven','low round','shaker frame','slats linen','bloom leaf','bronze brass',[1,3]],
 ['装饰艺术','644134 d9c39a f5eddc 185457 323f60 b68b54 efdcc6','stone','fan steps','globe saucer','border oval','stone open','frame slat','flute linen','form bloom','brass bronze',[1,2]],
 ['滨海蓝白','b99570 cbdbdd f8fcfb 486d8a 358087 b5d0cf e4d2b6','oak','bead coast','drum globe','stripe woven','open round','shaker slab','plain linen','sea hill','nickel dark',[0,2]],
 ['自然森系','99704a d9e0c8 f4f3e4 55704d 497265 c6b778 dabb8d','oak','garden reeds','paper cone','oval woven','round low','slat slab','slats linen','leaf bloom','dark bronze',[2,0]]
];
const slots=['backdrop','lamp','rug','table','front','headboard','print','fitting'];
export const homeStyles=rows.map(([name,palette,base,...parts],id)=>{
 const [wood,trim,wall,primary,secondary,cloth,floorTone]=palette.split(' ').map(c=>'#'+c);
 const sofa=parts.pop();
 const options=Object.fromEntries(slots.map((s,i)=>[s,parts[i].split(' ')]));
 return {id,name,wood,trim,wall,cloth,floorMat:floor[base],floorTone,options:{...options,sofa,color:[primary,secondary]}};
});
const metal={dark:'#343e3f',brass:'#c09950',bronze:'#966842',nickel:'#a6bab7'};
const locales=[[1,4,5,6,8,11],[0,3,4,5,8,11],[0,1,2,4,7,11],[1,3,4,5,7,9],[0,2,3,7,10,11],[0,2,3,7,9,10],[0,1,4,5,8,11],[1,2,5,6,9,10],[0,2,3,7,10,11],[1,3,4,5,6,8],[1,4,5,7,8,11],[0,2,3,6,9,10]];
export function homeDecor(door,estate){
 const {options,...decor}=homeStyles[city.pick(door,'home style',locales[estate])];
 for(const key of Object.keys(options))decor[key]=city.pick(door,'decor/'+key,options[key]);
 decor.metal=metal[decor.fitting];
 decor.picture=city.pick(door,'art shape',['wide','wide-mat','portrait']);
 return decor;
}
