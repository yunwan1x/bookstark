await tick(2);if(touch)await act('#touch-ride');else await press('f');
await tick(3);if(touch)await act('#touch-view');else await press('v');
if(touch)await page.setViewportSize({width:850,height:400});
await tick(3,true);
const audit=await page.evaluate(()=>guideTest.audit());
console.log('audit',JSON.stringify(audit.details.map(({faults,...data})=>data)),audit.samples);
writeFileSync('qa-elevated/'+device+'-audit.json',JSON.stringify(audit,null,2));
const send=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
const pedal=async down=>{
 if(!touch)return down?page.keyboard.down('w'):page.keyboard.up('w');
 if(!down)return send('touchEnd');
 const b=await page.locator('#touch-stick').boundingBox();
 const point={x:b.x+b.width/2,y:b.y+b.height/2,id:1};
 await send('touchStart',point);await send('touchMove',{...point,y:point.y-52});
 await page.waitForFunction(()=>qa.state().stick[0]>.75);
};
const checks=[];
await page.evaluate(()=>guideTest.stage('1232318116',null,44));
await shot('toll-approach');
for(const [id,j,name] of [['5523691870',null,'middle'],['1085511247',0,'left'],['1232318123',-1,'right']]){
 const before=await page.evaluate(([id,j])=>guideTest.stage(id,j,17),[id,j]);
 await shot('toll-'+name);
 await pedal(true);await tick(65,true);await pedal(false);
 const after=await page.evaluate(()=>guideTest.progress());
 console.log('drive',id,j,before,after);
 checks.push({before,after});
}
for(const {before,after} of checks){
 assert.ok(before.cabin&&after.cabin&&after.v< -14&&before.paid===after.paid);
}
assert.equal(audit.details.length,6);
assert.ok(audit.details.every(row=>row.count>1&&row.hits===0&&row.barriers===row.count+1));
assert.deepEqual(errors,[]);
