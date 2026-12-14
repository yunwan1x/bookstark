const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const test=require('node:test');
test('Only the latest active query owns search results, counters and retry',async()=>{
 const ids={},jobs=[],events={},loc={pathname:'/search',search:''},flush=()=>new Promise(r=>setImmediate(r));
 function el(id){return ids[id]={value:'',textContent:'0',dataset:{tab:id},setAttribute(){},classList:{toggle(){}},getAttribute(){return id},addEventListener(k,f){this[k]=f}}}
 const input=el('search-page-input'),btn=el('search-page-btn'),out=el('search-results'),tabs=['all','books'].map(el);
 const doc={getElementById:id=>ids[id]||el(id),querySelectorAll:()=>tabs,querySelector:()=>tabs[0],addEventListener(k,f){events[k]=f}};
 const state={loadingTimeout(k,c,o){this.retry=o.onAction},clear(){this.retry=null},render(c,o){c.innerHTML=o.type;this.action=o.onAction}};
 const ctx={document:doc,history:{replaceState(a,b,u){loc.search=u.slice(7)}},location:loc,AbortController,URLSearchParams,BookStarkState:state,console:{error(){}},escHtml:String,escAttr:String,
 fetch:(url,{signal})=>new Promise((res,reject)=>jobs.push({signal,url,reply:v=>res({ok:true,json:()=>v}),reject}))};
 ctx.window=ctx;vm.runInNewContext(fs.readFileSync('static/js/search.js','utf8'),ctx);
 const send=(q,more={})=>{input.value=q;input.keydown({key:'Enter',preventDefault(){},...more})};
 const data=name=>({code:0,data:{counts:{books:1},books:[{name,description:name,identify:'id'}]}});
 events.DOMContentLoaded();
 send('ni',{isComposing:true});send('ni',{keyCode:229});assert.equal(jobs.length,0);
 send('x+');send(' x+ ');btn.click();ctx.BookStarkSearch.doSearch('x+');assert.equal(jobs.length,1);
 jobs[0].reply(data('x+'));await flush();assert.equal((out.innerHTML.match(/<mark>x[+]<[/]mark>/g)||[]).length,2);
 send('y');ids.books.click();assert.match(out.innerHTML,/search-skeleton/);assert.equal(+ids['count-all'].textContent,0);
 input.value='';btn.click();assert(jobs[1].signal.aborted);assert.equal(state.retry,null);
 jobs[1].reply(data('late'));await flush();ids.all.click();assert.equal(out.innerHTML,'empty');
 send('A');let late;jobs.at(-1).reply(new Promise(r=>late=r));await flush();
 send('B');jobs.at(-1).reply(data('kept'));await flush();late(data('dropped'));await flush();assert.match(out.innerHTML,/kept/);
 send('C');const c=jobs.at(-1);send('D');const d=jobs.at(-1);c.reject(Error());await flush();assert.match(out.innerHTML,/skeleton/);
 state.retry();assert(d.signal.aborted);assert.notEqual(jobs.at(-1),d);
 jobs.at(-1).reject(Error());await flush();assert.equal(out.innerHTML,'error');state.action();
 jobs.at(-1).reply(data('ok'));await flush();assert.match(out.innerHTML,/ok/);
 const n=jobs.length;send('D');assert.equal(jobs.length,n+1);send('');assert(jobs.at(-1).signal.aborted);
});
