const icons = {
 brand:'<rect x="4" y="6" width="14" height="14" rx="2"/><path d="M8 6V4h12v12h-2M8 12h6m-6 4h4"/>',
 work:'<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V4h8v3M3 13h18m-11 0v2h4v-2"/>',
 family:'<path d="m3 10 9-7 9 7v10h-7v-6h-4v6H3z"/>',
 habit:'<path d="M20 7a8 8 0 0 0-14-1L3 10m0-6v6h6M4 17a8 8 0 0 0 14 1l3-4m0 6v-6h-6"/>',
 relationship:'<path d="M12 21 4 13a5 5 0 0 1 8-6 5 5 0 0 1 8 6z"/>',
 mind:'<path d="M9 18h6m-5 3h4M8 15a6 6 0 1 1 8 0l-1 2H9z"/>',
 search:'<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>',
 next:'<path d="m9 6 6 6-6 6"/>',
 save:'<path d="M6 4h12v17l-6-4-6 4z"/>',
 download:'<path d="M12 3v13m-5-5 5 5 5-5M4 17v4h16v-4"/>',
};
function icon(name){return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>'}
const domains = {
 work:{name:'职场反内耗',tone:'#294f85',wash:'#eaf1fc',hair:'#c6d7f0'},
 family:{name:'家庭亲子沟通',tone:'#8c4a0d',wash:'#fff1de',hair:'#f4d3a6'},
 habit:{name:'个人习惯养成',tone:'#176248',wash:'#e6f5ee',hair:'#afdeca'},
 relationship:{name:'亲密关系沟通',tone:'#963953',wash:'#ffeef2',hair:'#efc0cf'},
 mind:{name:'大众心理',tone:'#58418b',wash:'#f0eafa',hair:'#d6c6ef'}
};
const {books, cards, coverage, scenes, verification, records} = JSON.parse(document.getElementById('catalog-data').textContent);
const byId = id => document.getElementById(id);
const storageKey = 'living-scenes:saved';
const savedCardPrefix = storageKey + ':card:';
const cardById = new Map(cards.map(card => [card.id, card]));
function readSaved(){
 const raw = localStorage.getItem(storageKey);
 let stored;
 try { stored = JSON.parse(raw || '[]'); }
 catch (error) { console.warn('Could not read saved cards', error); }
 const favorites = new Set(Array.isArray(stored) ? stored.filter(id => cardById.has(id)) : []);
 for (const {id} of cards) {
   const choice = localStorage.getItem(savedCardPrefix + id);
   if (choice === '1') favorites.add(id);
   else if (choice === '0') favorites.delete(id);
 }
 return favorites;
}
let saved = new Set();
try { saved = readSaved(); }
catch (error) { console.warn('Could not read saved cards', error); }
let selected = cards[0].id;
let activeDomain = '';
let activeTag = '';
let view = 'scenes';
let selectedBook = books[0]?.id;
let bookFilter = '';
const bookById = new Map(books.map(book => [book.id, book]));
const primaryByBook = new Map(books.map(book => [book.id, []]));
for (const card of cards) if (card.book) primaryByBook.get(card.book).push(card);
const coverageByBook = new Map(coverage.map(entry => [entry.book, entry]));
const verificationByBook = new Map(verification.map(entry => [entry.book, entry]));
const fulltextByBook = new Map(records.map(entry => [entry.book, entry]));
const fulltextByCard = new Map(cards.map(card => [card.id, []]));
for (const record of records) {
 for (const finding of record.checked) {
   if (!finding.url) continue;
   for (const id of finding.cards ?? []) {
     fulltextByCard.get(id).push({book:bookById.get(record.book), finding});
   }
 }
}
const verificationLabel = {mapped:'已有卡对应',new:'本轮补卡',excluded:'未转成卡',unread:'待查正文'};
const scenesByCard = new Map();
const pageSize = 20;
for (const scene of scenes) {
 for (const {card} of scene.methods) {
   if (!scenesByCard.has(card)) scenesByCard.set(card, []);
   scenesByCard.get(card).push(scene);
 }
}
let revealEvidence = false;
let toastTimer;
const tags = ['委屈','拒绝','烦躁','冲突','拖延','忘记','犹豫'];
const tokenStyle = key => {
 const {tone,wash,hair} = domains[key];
 return `--tone:${tone};--wash:${wash};--hair:${hair}`;
};
const clean = text => text.trim().toLowerCase().replace(/[\s，。？！、,.!?]/g, '');
function score(query, names, terms){
 if (!query) return 1;
 const labels = names.map(clean);
 if (labels.includes(query)) return 1000;
 if (labels.some(label => label.includes(query))) return 100 + query.length;
 const matches = terms.map(clean).filter(term => term.length > 1 && (term.includes(query) || query.includes(term)));
 return matches.reduce((total, term) => total + term.length ** 2, 0);
}
function visibleCards(){
 const query = clean(byId('search').value);
 return cards.filter(card => {
   if (view === 'kit' && !saved.has(card.id)) return false;
   if (activeDomain && card.domain !== activeDomain) return false;
   if (activeTag && !card.tags.includes(activeTag)) return false;
   return !bookFilter || card.book===bookFilter || card.relatedBooks?.includes(bookFilter);
 }).map(card => ({
   card,
   score:score(query,[card.title,card.short,card.model ?? '',bookById.get(card.book)?.title ?? ''],
      [...card.tags,...card.keywords.split(/\s+/)])
 })).filter(item => item.score > 0)
   .sort((a,b)=>b.score-a.score).map(item=>item.card);
}
function visibleBooks(){
 const query = clean(byId('search').value);
 return books.filter(book => !activeDomain || book.domain===activeDomain)
   .map(book => ({book, rank:score(query,[book.title,book.original,book.author,...(book.aliases ?? [])],book.topics)}))
   .filter(item=>item.rank>0).sort((a,b)=>b.rank-a.rank).map(item=>item.book);
}
function drawKitCount(){
 byId('kit').textContent = saved.size ? `我的急救箱 · ${saved.size}` : '我的急救箱';
}
function drawControls(){
 const booksView = view === 'books';
 byId('domains').innerHTML = Object.entries(domains).map(([key,domain]) =>
   `<button class="tab" style="${tokenStyle(key)}" data-domain="${key}" aria-pressed="${activeDomain===key}">${icon(key)}<span>${domain.name}</span></button>`).join('');
 byId('filters').hidden = booksView;
 const availableTags = activeDomain ? tags.filter(tag=>cards.some(card=>card.domain===activeDomain&&card.tags.includes(tag))) : tags;
 const filterLabel = bookById.get(bookFilter)?.title;
 byId('filters').innerHTML = (filterLabel ? `<button class="chip book-filter" data-clear-book title="取消书目筛选">${filterLabel} ×</button>` : '') +
  '<span class="label">按困扰筛选</span>'+['',...availableTags].map(tag =>
   `<button class="chip" data-tag="${tag}" aria-pressed="${activeTag===tag}">${tag||'全部'}</button>`).join('');
 for (const id of ['scenes','books','kit']) byId(id).setAttribute('aria-pressed',view===id);
 drawKitCount();
 byId('heading').textContent = booksView ? '书目索引' : view==='kit' ? '我的急救箱' : '心理学场景卡';
 byId('subheading').textContent = booksView ? '按书名或主题查找来源，也可以查看每本书对应的行动卡。'
   : view==='kit' ? '收藏的行动卡可以随时回来翻看。' : '从正在发生的事出发，找到一句能说的话，或一个能做的动作。';
 const search = byId('search');
 search.setAttribute('aria-label',booksView?'搜索书目':'搜索场景');
 search.placeholder = booksView?'搜书名、作者或主题':'比如：被临时加活、孩子发脾气、总忘记做…';
}
function drawList(list, isBook){
 byId('list-title').textContent = isBook ? '书目列表' : view==='kit' ? '已收藏' : '场景索引';
 byId('count').textContent = `${list.length} ${isBook?'本':'张'}`;
 const id = isBook ? selectedBook : selected;
 const position = list.findIndex(item=>item.id===id);
 const page = isBook ? 0 : Math.max(0,Math.floor(position/pageSize));
 const pages = isBook ? 1 : Math.ceil(list.length/pageSize);
 const slice = isBook ? list : list.slice(page*pageSize,(page+1)*pageSize);
 const pager = byId('pagination');
 pager.hidden = pages<=1;
 if (pages>1) {
   pager.innerHTML = `<button type="button" data-page="-1" ${page===0?'disabled':''}>上一组</button><span>${page+1} / ${pages}</span><button type="button" data-page="1" ${page===pages-1?'disabled':''}>下一组</button>`;
 }
 const results = byId('results');
 const previousScroll = results.scrollTop;
 const previousLeft = results.scrollLeft;
 results.innerHTML = slice.length ? slice.map(item => {
   const label = isBook ? item.title : item.short;
   return `<button class="result" data-${isBook?'book':'card'}="${item.id}" style="${tokenStyle(item.domain)}" aria-current="${id===item.id}"><i></i><span><strong>${label}</strong><small>${isBook?`${item.author} · ${primaryByBook.get(item.id).length} 张`:domains[item.domain].name}</small></span>${icon('next')}</button>`;
 }).join('') : `<p class="empty">这里还没有匹配的${isBook?'书目':'卡片'}。</p>`;
 results.scrollTop = previousScroll;
 results.scrollLeft = previousLeft;
 // Keep the selection in the scrollable list without moving the outer page.
 const current = results.querySelector('[aria-current="true"]');
 if (current && results.clientHeight) {
   const row = current.getBoundingClientRect(), box = results.getBoundingClientRect();
   if (row.top < box.top) results.scrollTop += row.top - box.top;
   else if (row.bottom > box.bottom) results.scrollTop += row.bottom - box.bottom;
 }
}
function cardReadingLinks(card){
 const entries = fulltextByCard.get(card.id);
 if (!entries.length) return '';
 return `<div class="card-reading"><p><strong>已核对的书籍与研究出处</strong></p><ul>${entries.map(({book,finding}) =>
   `<li><a href="${finding.url}" target="_blank" rel="noopener noreferrer">《${book.title}》${finding.section} ↗</a><small>${finding.scope}</small></li>`
 ).join('')}</ul></div>`;
}

function publicTextAudit(record){
 if (!record) return '';
 const sources=record.access.map(entry=>`<li><a class="foot-action" href="${entry.url}" target="_blank" rel="noopener noreferrer">${entry.label} ↗</a><p>${entry.note}</p></li>`).join('');
 const findings=record.checked.map(item=>{
   const links=(item.cards || []).map(id=>`<button type="button" class="book-link" data-open-card="${id}">${cardById.get(id).short}</button>`).join('');
   return `<li><strong>${item.section}</strong><p>${item.scope}</p><p>${Array.isArray(item.findings)?item.findings.join('。'):item.findings}</p>${item.url?`<a class="foot-action" href="${item.url}" target="_blank" rel="noopener noreferrer">查看可读原文 ↗</a>`:''}${links?`<div class="chapter-cards">${links}</div>`:''}</li>`;
 }).join('');
 return `<details class="book-section public-text"><summary>查看公开正文复核</summary>
   ${findings?`<h3>公开正文核对记录（${record.checked.length} 条）</h3><ul class="text-findings">${findings}</ul>`:'<p class="index-status">公开正文仍待查阅。</p>'}
   <h3>试读和访问记录</h3><ul class="text-findings">${sources}</ul>
   <h3>仍待查阅的正文</h3><ul class="text-findings">${record.remaining.map(note=>`<li>${note}</li>`).join('')}</ul>
 </details>`;
}
function drawBook(book){
 if (!book) {
   byId('detail').innerHTML = '<div class="empty-card">试试用书名、作者或简短的主题词查找。</div>';
   return;
 }
 const audit = coverageByBook.get(book.id);
 const verified = verificationByBook.get(book.id);
 const publicText = fulltextByBook.get(book.id);
 const primary = primaryByBook.get(book.id);
 const related = cards.filter(card=>card.relatedBooks?.includes(book.id));
 const cardButton = card => `<button type="button" class="book-card" data-open-card="${card.id}"><span>${card.title}<small>${card.model ?? domains[card.domain].name}</small></span>${icon('next')}</button>`;
 byId('detail').innerHTML = `<article class="card book-detail" style="${tokenStyle(book.domain)}">
    <header class="card-head"><div><div class="category">${icon(book.domain)}${domains[book.domain].name}</div><h2>${book.title}</h2><p class="original">${book.original} · ${book.author}</p></div></header>
    <section class="book-section"><h3>主题索引</h3><ul class="book-topics">${book.topics.map(topic=>`<li>${topic}</li>`).join('')}</ul>
    <p class="index-status">${book.catalogStatus}</p><a class="foot-action" href="${book.url}" target="_blank" rel="noopener noreferrer">查看书目来源 ↗</a>${book.contentsUrl?`<a class="foot-action toc-link" href="${book.contentsUrl}" target="_blank" rel="noopener noreferrer">查看公开目录 ↗</a>`:''}</section>
    ${audit?`<details class="book-section coverage"><summary>查看覆盖范围</summary>
      <p>${audit.basis}</p>
      ${audit.links?.length?`<div class="coverage-links">${audit.links.map(link=>`<a class="foot-action" href="${link.url}" target="_blank" rel="noopener noreferrer">${link.label} ↗</a>`).join('')}</div>`:''}
      <h3>已转化的主题</h3><ul>${audit.covered.map(topic=>`<li>${topic}</li>`).join('')}</ul>
      <h3>卡片使用边界</h3><ul>${audit.excluded.map(topic=>`<li>${topic}</li>`).join('')}</ul>
    </details>`:''}
    ${verified?`<details class="book-section chapter-verification"><summary>查看章节核对</summary>
     <p class="original">${verified.edition}</p><p class="index-status">${verified.basis}</p>
     <div class="coverage-links">${verified.links.map(link=>`<a class="foot-action" href="${link.url}" target="_blank" rel="noopener noreferrer">${link.label} ↗</a>`).join('')}</div>
     <ul class="chapter-list">${verified.sections.map(section=>`<li>
       <span class="verification-status ${section.status}">${verificationLabel[section.status]}</span>
       <div><strong>${section.label}</strong><p>${section.note}</p>
       ${section.cards?.length?`<div class="chapter-cards">${section.cards.map(id=>`<button type="button" class="book-link" data-open-card="${id}">${cardById.get(id).short}</button>`).join('')}</div>`:''}</div>
     </li>`).join('')}</ul>
    </details>`:''}
    ${publicTextAudit(publicText)}
    <section class="book-section"><h3>以这本书为主的场景卡 · ${primary.length} 张</h3><div class="book-card-list">${primary.map(cardButton).join('')}</div></section>
    ${related.length?`<section class="book-section"><h3>也和这本书有关的场景</h3><div class="book-card-list">${related.map(cardButton).join('')}</div></section>`:''}
 </article>`;
}
const sceneArtwork = {
  stack: '<rect class="fill" x="30" y="12" width="48" height="51" rx="5"/><rect x="23" y="18" width="48" height="50" rx="5"/><path d="M33 31h25M33 40h25M33 49h15"/><circle class="solid" cx="73" cy="54" r="13"/><path class="white-line" d="M73 48v12m-6-6h12"/>',
  priority: '<rect class="fill" x="13" y="14" width="31" height="52" rx="5"/><rect x="62" y="14" width="31" height="52" rx="5"/><path d="M62 27h31M13 27h31M20 38h17m-17 10h13m37 1 5 5 10-11M47 40h12m-5-5 5 5-5 5"/>',
  bowls: '<path class="fill" d="M17 35h68a21 21 0 0 1-21 22H39a22 22 0 0 1-22-22Z"/><path d="M13 61h78M44 28l16-16m-4 19 17-17M30 43h11"/><path d="M81 16v12m-6-6h12"/>',
  walk: '<path class="fill" d="M52 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z"/><path d="m54 24-6 17-12 23M48 41l19 9 5 14M53 24l12 13 13 2m-25-15-16 2-9 11M15 66h74"/>',
  check: '<rect class="fill" x="28" y="13" width="48" height="53" rx="6"/><path d="M28 26h48M39 8v11m26-11v11m-27 24 8 8 17-16"/>',
  unread: '<rect class="fill" x="23" y="11" width="44" height="57" rx="8"/><path d="M39 57h13"/><path class="paper" d="M48 21h35a6 6 0 0 1 6 6v14a6 6 0 0 1-6 6H65l-10 7v-7h-7a6 6 0 0 1-6-6V27a6 6 0 0 1 6-6Z"/><path d="M53 33h24m-24 6h13"/>',
  replies: '<path class="fill" d="M17 15h41a7 7 0 0 1 7 7v14a7 7 0 0 1-7 7H40l-11 9v-9H17a7 7 0 0 1-7-7V22a7 7 0 0 1 7-7Z"/><path class="paper" d="M51 33h38a7 7 0 0 1 7 7v14a7 7 0 0 1-7 7h-6v9l-12-9H51a7 7 0 0 1-7-7V40a7 7 0 0 1 7-7Z"/><path d="M22 28h21m12 19h28m-28 6h16"/>',
  ticket: '<path class="fill" d="M18 24h67v11a7 7 0 1 0 0 14v11H18V49a7 7 0 0 0 0-14z"/><path d="M61 29v4m0 7v4m0 7v4M32 38h18m-18 9h13"/>',
  time: '<circle class="fill" cx="52" cy="40" r="25"/><path d="M52 25v15l11 7M44 9h16m-8 0v6"/>',
  fork: '<path d="M19 40h25a15 15 0 0 0 11-5l17-16h13M44 40a15 15 0 0 1 11 5l17 16h13M78 12l7 7-7 7m0 28 7 7-7 7"/><circle class="fill" cx="21" cy="40" r="7"/>'
};
const sceneSequences = {
  'work-priority':['stack','priority'],
  'habit-cue':['bowls','walk','check'],
  'relationship-reply':['unread','replies'],
  'mind-sunk-cost':['ticket','time','fork'],
  'work-feedback':['unread','priority'],
  'work-spotlight':['unread','check','replies'],
  'family-praise':['unread','replies'],
  'family-choice':['check','fork','stack'],
  'habit-start-small':['stack','check','priority'],
  'habit-fallback':['walk','time','fork'],
  'relationship-good-news':['unread','replies'],
  'relationship-new-activity':['replies','fork','time'],
  'mind-anchor':['ticket','stack','check'],
  'mind-default':['time','ticket','check']
};
const defaultSequences = {
 work:{compare:['stack','priority'],flow:['stack','time','check']},
 family:{compare:['unread','replies'],flow:['replies','fork','check']},
 habit:{compare:['stack','check'],flow:['time','walk','check'],loop:['time','walk','check']},
 relationship:{compare:['unread','replies'],flow:['unread','replies','check']},
 mind:{compare:['stack','fork'],flow:['ticket','time','fork']}
};
function scenePicture(name){
  if (!name) return '';
  return `<svg class="scene-picture" viewBox="0 0 104 76" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="4" width="90" height="68" rx="18" fill="var(--wash)" stroke="none"/>${sceneArtwork[name]}</svg>`;
}
function icebergPicture(){
  return `<svg viewBox="0 0 184 174" role="img" aria-label="水面上是看得见的反应，水面下是可以询问的原因">
    <rect x="2" y="2" width="180" height="170" rx="11" fill="#fff8ed"/>
    <path fill="#fae1b6" d="M2 66h180v95a11 11 0 0 1-11 11H13a11 11 0 0 1-11-11z"/>
    <path d="M9 99q12-5 24 0m106 6q14-6 28 0M15 141q12-5 24 0m94 2q12-5 24 0" fill="none" stroke="#d9a261" stroke-width="1.5" stroke-linecap="round"/>
    <path d="M26 66 67 24l19 18 18-24 46 48Z" fill="#fff" stroke="#a55c21" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M26 66l23 48 37 41 37-27 27-62Z" fill="#efb96c" stroke="#a55c21" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M49 114l21-18 16 59m-16-59 23-30 18 35 12 27m-56-104 1 42m36-48 5 48" fill="none" stroke="#bd792f" stroke-width="1.5"/>
    <path d="M4 66h176" stroke="#99531a" stroke-width="2.5" stroke-dasharray="5 4"/>
  </svg>`;
}
function markupDiagram(card){
 const sequence = sceneSequences[card.id] || defaultSequences[card.domain][card.layout];
 const nodes = card.nodes.map(([title,text],index) =>
   `<div class="node ${sequence?'scene-node':''}">${scenePicture(sequence?.[index])}<div><strong>${title}</strong><span>${text}</span></div></div>`
 );
 let inside;
 switch (card.layout) {
  case 'compare':
   inside = `<div class="pair">${nodes.join('')}</div>`;
   break;
  case 'iceberg':
   inside = `<div class="iceberg">${icebergPicture()}<div>${nodes.join('')}</div></div>`;
   break;
  default:
   inside = `<div class="flow">${nodes.join('<span class="arrow" aria-hidden="true">→</span>')}</div>`;
   if (card.layout === 'loop') inside += `<div class="loop-note">${icon('habit')}下一次遇到这个场景，可以再试一次</div>`;
 }
 return `<section class="diagram"><h3>${card.diagramTitle}</h3>${inside}</section>`;
}
function drawCard(card){
 if(!card){
   let message = '试试简短的场景词，比如「加活」或「散步」。';
   if (view==='kit') message = saved.size
     ? '收藏中没有匹配的卡片。 <button type="button" class="chip" data-clear-filters>清除筛选</button>'
     : '可以先回到卡片库，收藏一张常用卡。';
   byId('detail').innerHTML = `<div class="empty-card">${message}</div>`;
   return;
 }
 const isSaved = saved.has(card.id);
 const primary = bookById.get(card.book);
 const related = (card.relatedBooks || []).map(id=>bookById.get(id)).filter(Boolean);
 const relatedMethods = new Map((card.relatedMethods || []).map(relation=>[relation.book,relation.use]));
 const alternatives = scenesByCard.get(card.id) || [];
 const bookLink = (book, relation) => `<button class="book-link" data-open-book="${book.id}"><span>${relation}</span> 《${book.title}》</button>`;
 byId('detail').innerHTML = `<article class="card" style="${tokenStyle(card.domain)}">
   <header class="card-head"><div><div class="category">${icon(card.domain)}${domains[card.domain].name}</div><h2>${card.title}</h2></div>
   <div class="head-actions"><button class="icon-btn" data-action="save" aria-label="${isSaved?'取消收藏':'收藏卡片'}" aria-pressed="${isSaved}">${icon('save')}</button></div></header>
   ${markupDiagram(card)}
   <section class="script"><div><h3>现在可以这样做</h3><p>${card.action}</p></div><button class="copy" data-action="copy">复制</button></section>
   ${primary || related.length ? `<section class="card-books" aria-label="书目映射">
     <strong>参考书目</strong>${primary?bookLink(primary,'主要书目'):''}${related.filter(book=>!relatedMethods.has(book.id)).map(book=>bookLink(book,'补充视角')).join('')}
   ${relatedMethods.size?`<div class="related-methods">${related.filter(book=>relatedMethods.has(book.id)).map(book=>`<div>${bookLink(book,'搭配方法')}<p>${relatedMethods.get(book.id)}</p></div>`).join('')}</div>`:''}
   </section>`:''}
   ${alternatives.map(scene=>`<section class="book-section scene-alternatives"><h3>${scene.title}的其他做法</h3><div class="book-card-list">${scene.methods.filter(method=>method.card!==card.id).map(method=>{
     const next=cardById.get(method.card);
     return `<button type="button" class="book-card" data-open-card="${next.id}"><span>${method.when}<small>${next.short}</small></span>${icon('next')}</button>`;
   }).join('')}</div></section>`).join('')}
   <footer class="card-foot"><span class="footer-source">${card.source}</span><button class="foot-action" data-action="evidence" aria-expanded="${revealEvidence}" aria-controls="evidence-details">${revealEvidence?'收起依据':'查看依据'}</button>
   <button class="foot-action" data-action="download">${icon('download')} 保存图片</button></footer>
   <section class="evidence-details" id="evidence-details" ${revealEvidence?'':'hidden'}>${card.model?`<p><strong>理论或模型</strong> ${card.model}</p>`:''}<p><strong>依据类型</strong> ${card.kind}</p><p><strong>${card.kind==='实践框架'?'框架说明':'依据说明'}</strong> ${card.evidence}</p><p><strong>适用边界</strong> ${card.limit}</p>${card.reading?`<p><strong>延伸阅读</strong> ${card.reading}</p>`:''}<a href="${card.url}" target="_blank" rel="noopener noreferrer">查看依据原文 ↗</a>${cardReadingLinks(card)}</section>
 </article>`;
}
function render(){
 if (view==='books') {
   const list = visibleBooks();
   if (!list.some(book=>book.id===selectedBook)) selectedBook = list[0]?.id;
   drawControls(); drawList(list,true); drawBook(list.find(book=>book.id===selectedBook));
   return;
 }
 const list = visibleCards();
 if (!list.some(card => card.id===selected)) {
   selected = list[0]?.id;
   revealEvidence = false;
 }
 drawControls();
 drawList(list,false);
 drawCard(list.find(card => card.id===selected));
}
function refreshSaved(){
 try {
   const latest = readSaved();
   if (latest.size !== saved.size || [...latest].some(id => !saved.has(id))) {
     saved = latest;
     if (view==='kit') render();
     else {
       // An unrelated bookmark change must not collapse open book sections.
       drawKitCount();
       const button = byId('detail').querySelector('[data-action="save"]');
       if (button) {
         button.setAttribute('aria-pressed',saved.has(selected));
         button.setAttribute('aria-label',saved.has(selected)?'取消收藏':'收藏卡片');
       }
     }
   }
 } catch (error) { console.warn('Could not refresh saved cards', error); }
}
function notify(message){
 clearTimeout(toastTimer);
 byId('toast').textContent = message;
 byId('toast').hidden = false;
 toastTimer = setTimeout(() => {byId('toast').hidden = true}, 1800);
}
async function copyText(text){
 try { await navigator.clipboard.writeText(text); }
 catch {
   const input = document.createElement('textarea');
   input.value = text;
   input.style.position = 'fixed';
   input.style.opacity = 0;
   const focused = document.activeElement;
   document.body.append(input);
   try {
     input.select();
     if (!document.execCommand('copy')) throw new Error('copy unavailable');
   } finally {
     input.remove();
     focused?.focus({preventScroll:true});
   }
 }
}
byId('brand').insertAdjacentHTML('afterbegin',icon('brand'));
byId('search-box').insertAdjacentHTML('afterbegin',icon('search'));
byId('search').addEventListener('input',()=>{
 const results = byId('results');
 results.scrollTop=0; results.scrollLeft=0;
 if (view==='books') selectedBook=undefined;
 else { selected=undefined; revealEvidence=false; }
 render();
});
byId('domains').addEventListener('click',event=>{
 const button = event.target.closest('[data-domain]');
 if (!button) return;
 activeDomain = activeDomain===button.dataset.domain ? '' : button.dataset.domain;
 activeTag = ''; bookFilter='';
 render();
 byId('domains').querySelector(`[data-domain="${button.dataset.domain}"]`).focus();
});
byId('filters').addEventListener('click',event=>{
 if (event.target.closest('[data-clear-book]')) { bookFilter=''; render(); return; }
 const button = event.target.closest('[data-tag]');
 if (!button) return;
 activeTag = activeTag===button.dataset.tag ? '' : button.dataset.tag;
 render();
 byId('filters').querySelector(`[data-tag="${button.dataset.tag}"]`).focus();
});
function switchView(next){
 view=next;
 activeDomain=''; activeTag=''; bookFilter=''; revealEvidence=false;
 byId('search').value='';
 const results = byId('results');
 results.scrollTop=0; results.scrollLeft=0;
 render();
}
for (const id of ['scenes','books','kit']) {
 byId(id).addEventListener('click',()=>switchView(view===id && id!=='scenes'?'scenes':id));
}
byId('pagination').addEventListener('click',event=>{
 const button = event.target.closest('[data-page]');
 if (!button) return;
 const list = visibleCards();
 const page = Math.floor(list.findIndex(card=>card.id===selected)/pageSize);
 const nextPage = page+Number(button.dataset.page);
 const next = list[nextPage*pageSize];
 if (!next) return;
 selected=next.id; revealEvidence=false;
 const results=byId('results');
 results.scrollTop=0; results.scrollLeft=0;
 render();
 (byId('pagination').querySelector(`[data-page="${button.dataset.page}"]:enabled`)
   || results.querySelector('.result')).focus();
});
byId('results').addEventListener('click',event=>{
 const bookButton = event.target.closest('[data-book]');
 if (bookButton) {
   selectedBook=bookButton.dataset.book;
   render();
   byId('results').querySelector(`[data-book="${selectedBook}"]`).focus();
   return;
 }
 const button = event.target.closest('[data-card]');
 if (!button) return;
 selected = button.dataset.card;
 revealEvidence = false;
 render();
 byId('results').querySelector(`[data-card="${selected}"]`).focus();
});
byId('detail').addEventListener('click',async event=>{
 if (event.target.closest('[data-clear-filters]')) {
   switchView(view);
   byId('search').focus();
   return;
 }
 const openBook=event.target.closest('[data-open-book]');
 if (openBook) {
   selectedBook=openBook.dataset.openBook; switchView('books'); byId('books').focus();
   return;
 }
 const openCard=event.target.closest('[data-open-card]');
 if (openCard) {
   const next=openCard.dataset.openCard;
   const sourceBook=view==='books'?selectedBook:'';
   const target=cardById.get(next);
   switchView('scenes');
   bookFilter=target.book===sourceBook || target.relatedBooks?.includes(sourceBook) ? sourceBook : '';
   selected=next; render();
   byId('detail').querySelector('.card-head h2').setAttribute('tabindex','-1');
   byId('detail').querySelector('.card-head h2').focus();
   return;
 }
 const button = event.target.closest('[data-action]');
 if (!button) return;
 const card = cardById.get(selected);
 switch(button.dataset.action){
   case 'evidence':
     revealEvidence = !revealEvidence;
     drawCard(card);
     byId('detail').querySelector('[data-action="evidence"]').focus();
     break;
   case 'save':
     const add = !saved.has(card.id);
     // Write just this explicit choice. A cancellation also overrides the old array.
     try { localStorage.setItem(savedCardPrefix + card.id, add ? '1' : '0'); }
     catch { notify('保存失败，请重试'); break; }
     if (!add && view==='kit') {
       const list = visibleCards();
       const index = list.findIndex(item => item.id===card.id);
       selected = (list[index+1] || list[index-1])?.id;
       revealEvidence = false;
     }
     if (add) saved.add(card.id); else saved.delete(card.id);
     render();
     (byId('detail').querySelector('[data-action="save"]') || byId('kit')).focus();
     notify(saved.has(card.id) ? '已加入我的急救箱' : '已取消收藏');
     break;
   case 'download':
     try { await downloadCard(card,domains[card.domain],bookById.get(card.book)); }
     catch { notify('图片生成失败，请重试'); }
     break;
   case 'copy':
     try { await copyText(card.action); if (button.isConnected) notify('已复制'); }
     catch { if (button.isConnected) notify('可以手动选中这段文字复制'); }
     break;
 }
});
window.addEventListener('storage', ({key}) => {
 if (key === null || key === storageKey || key?.startsWith(savedCardPrefix)) refreshSaved();
});
window.addEventListener('pageshow', refreshSaved);
render();
