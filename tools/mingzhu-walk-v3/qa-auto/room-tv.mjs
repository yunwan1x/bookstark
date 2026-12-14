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
page.on('response',r=>{if(r.status()>=400)console.log('stream',r.status(),new URL(r.url()).hostname)});
await use();
if(process.env.SATELLITE){
 await tap('.scope-tab[data-scope="satellite"]');
 await page.locator('.channel-row').filter({hasText:process.env.SATELLITE}).first().click();
}
const playing=async id=>{
 await page.waitForFunction(id=>{
  const h=document.querySelector('.living-tv'),video=h?.shadowRoot?.querySelector('video');
  return (!id||h?.wall?.getState().slots[0]?.channelId===id)&&video?.videoWidth>0&&video.currentTime>0&&video.readyState>=2;
 },id,{timeout:35000});console.log('playing',await tv());
};
await page.waitForTimeout(2200);await shot('live-boot');console.log('tv',await tv());
await playing(null);
const status=()=>page.evaluate(()=>roomTV());
const first=await tv();
await page.evaluate(()=>window.sameVideo=document.querySelector('.living-tv').wall.activeVideo());
await tap('.tv-max');await page.waitForTimeout(3600);
assert.ok(await page.locator('.tv-remote button:last-child').isVisible());
await tap('.tv-remote button:last-child');assert.ok((await status()).open);
await tap('#btn-fullscreen');await page.waitForTimeout(450);
await tap('.tv-remote button:nth-child(3)');await tick(3,true);
await page.waitForTimeout(400);await tick(3,true);await shot('3d-live-sofa');
const a=await status();console.log('3D',a,await tv());
assert.ok(!a.open&&a.visible&&a.sitting&&a.version>0);
await tap('#room-remote button:first-child');await tick(3,true);
await shot('3d-live-standing');const b=await status();console.log('standing',b);
assert.ok(!b.sitting&&b.version>a.version);
await tap('#room-remote button:first-child');await tick(2,true);
assert.equal((await tv()).slot.channelId,first.slot.channelId);
assert.ok((await tv()).time>first.time);
if(touch)await tap('#touch-view');else await press('v');await tick(3,true);await shot('3d-live-third');
await tap('#room-remote button:nth-child(2)');
assert.ok(await page.evaluate(()=>window.sameVideo===document.querySelector('.living-tv').wall.activeVideo()));
await tap('.tv-max');await press('Escape');await page.waitForTimeout(200);assert.ok((await status()).open);
assert.ok(await page.locator('.tv-room').isVisible());
await press('Escape');await tick(3);assert.ok(!(await status()).open);
await page.keyboard.down('s');await tick(3);await page.keyboard.up('s');
assert.equal((await status()).sitting,false);
await tap('#room-remote button:nth-child(2)');await tap('.tv-room');await tick(3);
await tap('#room-remote button:last-child');await tick(3,true);
assert.equal(await page.locator('.living-tv').count(),0);
assert.ok(!(await status()).visible);
assert.ok(await page.evaluate(()=>sameVideo.paused));
await page.evaluate(()=>toyCheck.walk(4.9,8.04,Math.PI/2,0));
await use();await playing(first.slot.channelId);await tap('.tv-room');await tick(3,true);
assert.ok((await status()).sitting);
await page.evaluate(()=>drive.goto('mall'));await tick(3);
assert.equal(await page.locator('#home-tv,#room-remote').count(),0);
const mediaErrors=errors.filter(s=>/Failed to load resource:.*(40[34]|ERR_FAILED)|Access to XMLHttpRequest at 'https:\/\//.test(s));
assert.deepEqual(errors.filter(s=>!mediaErrors.includes(s)),[]);
console.log('3D TV OK',device);
