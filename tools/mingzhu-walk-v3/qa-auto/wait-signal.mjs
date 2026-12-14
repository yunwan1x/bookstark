const waiting=await page.evaluate(()=>waitSignal());
console.log('wait and resume',JSON.stringify(waiting));
assert.ok(waiting[1].includes('路口等候放行')&&waiting.slice(2).every(Boolean));assert.deepEqual(errors,[]);
