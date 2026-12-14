const survey=await page.evaluate(()=>houseSurvey());
writeFileSync('qa-auto/building-survey.json',JSON.stringify(survey));
console.log('building survey',survey.result.length,survey.skip,survey.missing.length,survey.missing.slice(0,4));
