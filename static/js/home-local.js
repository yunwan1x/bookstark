// Read only. This projection neither persists the dashboard nor creates a
// second outbox. Recent history, heatmap and global counts are server facts.
(function(host) {
  'use strict';
  const valid = n => Number.isSafeInteger(n) && n > 0;
  const assert = ok => { if (!ok) throw Error('home-owner'); };
  function same(a,b) { return a && b && a.member_id === b.member_id && a.epoch === b.epoch; }
  function stamp(row, sort) {
    const created=Date.parse(row.create_time);
    const updated=row.pending ? row.time || Date.parse(row.modify_time) : Date.parse(row.modify_time) || row.time;
    return sort==='created' ? created || updated : updated || created;
  }
  function day(t) {
    const d=new Date(t);
    if (!Number.isFinite(d.getTime())) return '';
    return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  }
  const mdImgRe = /!\[([^\]]*)\]\(([^()\r\n]*(?:\([^()\r\n]*\)[^()\r\n]*)*)\)/g;
  const htmlImgRe = /<img\b[^>]*>/gi;
  const truncHtmlImgRe = /<img\b[^>]*$/i;
  const htmlSrcRe = /\bsrc\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i;
  const htmlAltRe = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;
  const truncImgRe = /!\[[^\]]*(?:\]\([^)]*)?$/;
  const genericAltRe = /^(?:img|pxl|dsc|dji|wx|mmexport|screenshot|screen[_ -]?shot|photo|pic|image|paste|pasted|upload|blob|file|untitled)[_\-\s0-9a-z]*$/i;
  const uuidAltRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const imgExtRe = /\.(?:jpe?g|png|gif|webp|bmp|svg|heic|avif)$/i;
  function safeImgUrl(raw) {
    if (typeof raw !== 'string') return '';
    let s = raw.trim();
    if (!s) return '';
    if (s.startsWith('<')) {
      const end = s.indexOf('>');
      s = end > 1 ? s.slice(1, end).trim() : '';
    } else {
      s = s.split(/\s+/)[0] || '';
    }
    if (!s || /[\s"'<>]/.test(s)) return '';
    if (s.startsWith('/upload-files/')) return (s.startsWith('//') || s.includes('..') || s.includes('\\')) ? '' : s;
    try {
      const u = new URL(s);
      if ((u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password) return u.href;
    } catch (_) {}
    return '';
  }
  function meaningfulAlt(alt) {
    const s = String(alt || '').trim();
    if (!s || imgExtRe.test(s) || /^[\d\-_.\s]+$/.test(s) || uuidAltRe.test(s) || genericAltRe.test(s)) return '';
    return s.slice(0, 50);
  }
  function cleanNoteLine(s) {
    return String(s || '')
      .replace(mdImgRe, ' ')
      .replace(htmlImgRe, ' ')
      .replace(truncHtmlImgRe, ' ')
      .replace(truncImgRe, ' ')
      .replace(/[#*`\r\n]/g, ' ')
      .replace(/^[>\-\s]+/, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 50);
  }
  function extractLocalImageMeta(rawTitle, content, imageOnlyTitle = '图片笔记') {
    const imgs = [];
    for (const m of content.matchAll(mdImgRe)) {
      const u = safeImgUrl(m[2]);
      if (u) imgs.push({ pos: m.index || 0, url: u, alt: m[1] || '' });
    }
    for (const m of content.matchAll(htmlImgRe)) {
      const sm = m[0].match(htmlSrcRe);
      const u = safeImgUrl(sm && (sm[1] || sm[2] || sm[3]));
      if (u) {
        const am = m[0].match(htmlAltRe);
        imgs.push({ pos: m.index || 0, url: u, alt: (am && (am[1] || am[2] || am[3])) || '' });
      }
    }
    imgs.sort((a, b) => a.pos - b.pos);
    const thumb = imgs[0]?.url || '';
    const image_count = imgs.length;
    const raw = typeof rawTitle === 'string' ? rawTitle.trim() : '';
    const looksImg = /!\[|<img/i.test(raw);
    let title = raw;
    if (!raw || looksImg) {
      title = cleanNoteLine(raw);
      if (!title) {
        for (const line of content.replace(mdImgRe, ' ').replace(htmlImgRe, ' ').split('\n')) {
          const c = cleanNoteLine(line);
          if (c) { title = c; break; }
        }
      }
      if (!title) {
        for (const img of imgs) {
          const a = meaningfulAlt(img.alt);
          if (a) { title = a; break; }
        }
      }
      if (!title && (image_count > 0 || looksImg)) title = imageOnlyTitle;
    }
    return { title, thumb, image_count };
  }
  function project(name,row,account,options) {
    if (row?.member_id!==account.member_id || row.is_public || row.visibility || row.shared ||
        row.is_shared || row.parent_id || row.topic_id || row.blocked || row.issue ||
        row.password || row.encrypted || row.is_encrypted) return;
    if (name!=='notes' && !same(row,account)) return;
    const ts=stamp(row,options.sort);
    const date=day(ts);
    if (options.end && (!date || date>options.end)) return;
    let title,url,badge,thumb='',image_count=0;
    switch(name) {
    case 'notes': {
      if (typeof row.blog_content!=='string' || row.blog_content.startsWith('ENC:v1:') ||
          (row.blog_type && row.blog_type!=='note') || (row.editor_type && row.editor_type!=='markdown')) return;
      if (!valid(row.blog_id) && !row.pending) return;
      const meta = extractLocalImageMeta(row.blog_title, row.blog_content);
      title = meta.title || row.blog_content;
      thumb = meta.thumb;
      image_count = meta.image_count;
      url=valid(row.blog_id)?'/notes?tab=notes&id='+row.blog_id:'/notes';
      badge='markdown';
      break;
    }
    case 'tasks':
      if (!valid(row.task_id) && !row.pending) return;
      if (typeof row.content !== 'string') return;
      title=row.content;
      if (/!\[|<img/i.test(title)) {
        ({title, thumb, image_count} = extractLocalImageMeta(title, title, '图片待办'));
      }
      url='/notes?tab=tasks'+(valid(row.task_id)?'&task_id='+row.task_id:'');
      badge=row.done?'已完成':'待处理';
      break;
    case 'bookmarks':
      if ((!valid(row.bookmark_id) && !row.pending) || typeof row.url!=='string') return;
      try {
        const target=new URL(row.url);
        if (!['http:','https:'].includes(target.protocol) || target.username || target.password) return;
        url=target.href;
      } catch (_) { return; }
      title=row.title || url;
      break;
    default: return;
    }
    if(typeof title!=='string') return;
    const out = {title:title.trim().slice(0,180),url,badge,date,ts:Number.isFinite(ts)?ts:0};
    if (thumb) out.thumb = thumb;
    if (image_count > 0) out.image_count = image_count;
    return out;
  }
  async function bind(expected) {
    const local=host.BookStarkLocal;
    if (!local) throw Error('home-storage');
    const member=await local.ready;
    const owner=await local.active();
    assert(valid(member) && owner?.member_id===member && typeof owner.epoch==='string' && owner.epoch &&
      (expected===0 || expected===member));
    const identity=Object.freeze({member_id:member,epoch:owner.epoch});
    async function verify() {
      const info=await local.read(true);
      assert(info?.member_id===member && !info.auth && !info.disabled && same(identity,await local.active()));
    }
    await verify();
    async function sections(options) {
      const notes=await local.read(false);
      assert(notes?.member_id===member && !notes.auth && !notes.disabled);
      // An older or unavailable item database must not hide valid notes.
      let extras, timer;
      if (host.BookStarkOfflineItems?.overview) {
        try {
          // A blocked upgrade in an optional store cannot strand notes on a
          // blank startup screen. A later items-change retries the projection.
          extras=await Promise.race([host.BookStarkOfflineItems.overview(),
            new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1200);})]);
        } catch (_) { extras=null; }
        finally { clearTimeout(timer); }
      }
      if (extras) assert(same(extras,identity));
      const result=[];
      for (const key of ['notes','tasks','bookmarks']) {
        const data=key==='notes' ? notes : extras?.[key];
        if (!data) continue;
        if (key!=='notes') assert(same(data,identity));
        if (data.status==='auth') continue;
        const rows=key==='notes'?data.notes:data.rows;
        if (!Array.isArray(rows)) continue;
        const items=[];
        for (const row of rows) {
          const item=project(key,row,identity,options);
          if (item) items.push(item);
        }
        items.sort((a,b)=>b.ts-a.ts);
        result.push({key,local:true,prepared:!!data.prepared,items:items.slice(0,options.limit)});
      }
      await verify();
      return result;
    }
    return Object.freeze({member,verify,sections});
  }
  host.BookStarkHomeSource=Object.freeze({bind});
})(window);
