page.setDefaultTimeout(55000);
const tap=s=>touch?page.locator(s).first().tap():page.locator(s).first().click();
const use=async()=>{if(touch)await tap('#touch-ride');else await press('f');await tick(2);};
const tv=()=>page.evaluate(()=>{
 const h=document.querySelector('.living-tv'),root=h?.shadowRoot,video=root?.querySelector('video');
 return {slot:h?.wall?.getState().slots[0],width:video?.videoWidth,time:video?.currentTime,frames:video?.getVideoPlaybackQuality().totalVideoFrames,
  stage:root?.getElementById('video-stage').getBoundingClientRect().toJSON(),vw:innerWidth,vh:innerHeight};
});
await page.evaluate(()=>{drive.goto('greenHome');qa.tick(3);toyCheck.walk(4.18,4.25,0,0);toyCheck.walk(4.12,7.76,-Math.PI/2,180);toyCheck.walk(4.94,8.08,Math.PI/2,-177);});
console.log(await page.evaluate(()=>toyCheck.state()));
await use();
const playing=async id=>{
 await page.waitForFunction(id=>{
  const h=document.querySelector('.living-tv'),video=h?.shadowRoot?.querySelector('video');
  return (!id||h?.wall?.getState().slots[0]?.channelId===id)&&video?.videoWidth>0&&video.currentTime>0&&video.readyState>=2;
 },id,{timeout:35000});console.log('playing',await tv());
};
await page.waitForTimeout(2200);await shot('live-boot');console.log('tv',await tv());
await playing(null);const first=(await tv()).slot.channelId;assert.ok(['10002','10023'].includes(first));await shot('live-tv');
await tap('.tv-max');await page.waitForTimeout(250);await shot('live-max');
const max=await tv();assert.ok(Math.abs(max.stage.width-max.vw)<2&&Math.abs(max.stage.height-max.vh)<2);
console.log('maximum',max.stage);await tap('#btn-play-pause');assert.ok((await tv()).slot.paused);
await tap('#btn-play-pause');const muted=(await tv()).slot.muted;await tap('#btn-mute');assert.equal((await tv()).slot.muted,!muted);
if(await page.locator('#btn-quality-picker').isVisible()){await tap('#btn-quality-picker');assert.ok(await page.locator('#quality-menu').isVisible());}
console.log('line menu');await tap('#btn-line-picker');assert.ok(await page.locator('#line-menu').isVisible());
await tap('#btn-line-picker');
if(touch)await tap('.tv-remote button:nth-child(2)');else await press('ArrowDown');
await page.waitForTimeout(240);assert.notEqual((await tv()).slot.channelId,first);
const last=first==='10002'?'10004':first;
if(first==='10023'){
 if(touch)await tap('.tv-remote button:first-child');else await press('ArrowUp');
}else{
if(touch)await tap('.tv-remote button:nth-child(2)');else await press('ArrowDown');
}
await playing(last);await shot('live-next');
await tap('.tv-remote button:last-child');await tap('#btn-fullscreen');await page.waitForTimeout(300);
console.log('fullscreen',await tv());await tap('.tv-remote button:last-child');
await tap('.tv-off');await tick(5,true);
assert.equal(await page.locator('.living-tv').count(),0);await shot('live-room');
await use();await playing(last);await tap('.tv-off');await tick(2);
const mediaErrors=errors.filter(s=>/Failed to load resource:.*(40[34]|ERR_FAILED)|Access to XMLHttpRequest at 'https:\/\//.test(s));
console.log('external stream errors',mediaErrors.length);assert.deepEqual(errors.filter(s=>!mediaErrors.includes(s)),[]);console.log('TV OK',device);
page.setDefaultTimeout(100000);
