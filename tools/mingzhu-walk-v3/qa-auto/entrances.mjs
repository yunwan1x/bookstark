const all=await page.evaluate(()=>transport.audit());console.log('all doorways',JSON.stringify(all));assert.equal(all.passed,94);
