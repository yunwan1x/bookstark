// Private bookmarks only. No storage, DOM or transport. Persist the whole entry,
// recheck the authenticated owner+epoch on commit, and send only entry.op.
(function (host) {
  'use strict';
  const freeze = Object.freeze;
  const field = freeze({title:'title', description:'description', set_pinned:'is_pinned'});
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const check = (ok, code) => { if (!ok) throw new Error('bookmark-'+code); };
  const opID = x => typeof x === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(x);

  function binding(owner, input) {
    check(record(owner) && positive(owner.member_id) && typeof owner.epoch === 'string' &&
      owner.epoch.trim() && record(input) &&
      (!has(input,'member_id') || input.member_id === owner.member_id) &&
      (!has(input,'epoch') || input.epoch === owner.epoch), 'owner');
    return {member_id:owner.member_id, epoch:owner.epoch};
  }
  function timestamp(s) {
    check(typeof s === 'string' &&
      /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(s) &&
      Number.isFinite(Date.parse(s)) && new Date(s.slice(0,10)).toISOString().slice(0,10) === s.slice(0,10),'time');
    return s;
  }
  // Go checks byte lengths, not JS UTF-16 length. Avoid silent loss of lone
  // surrogates in transport; don't put bookmark contents in validation errors.
  function text(value, limit, name) {
    check(typeof value === 'string' && value.length <= limit && !/[\p{Cc}\p{Cs}]/u.test(value) &&
      new TextEncoder().encode(value).length <= limit, name);
    return value;
  }
  function address(value) {
    text(value,2048,'url');
    const authority = /^https?:\/\/([^/?#]+)/i.exec(value)?.[1];
    check(authority && !authority.includes('@') && !value.includes('\\') &&
      value.trim() === value && !/%(?![\da-f]{2})/i.test(value.split(/[?#]/)[0]), 'url');
    let parsed;
    try { parsed = new URL(value); } catch (_) { throw new Error('bookmark-url'); }
    check(parsed.hostname && !parsed.username && !parsed.password &&
      (parsed.protocol === 'https:' || parsed.protocol === 'http:'), 'url');
    // The database uses the exact URL as a unique key. Never replace it with
    // .href, a decoded form, a lower-cased host or a stripped query/fragment.
    return value;
  }
  function normalize(name, value) {
    if (name === 'url') return address(value);
    if (name === 'description') return text(value,2000,name);
    if (name === 'title') {
      const trimmed = text(value,500,name).replace(/^\p{White_Space}+|\p{White_Space}+$/gu,'');
      check(trimmed.length > 0,name);
      return trimmed;
    }
    check(name === 'is_pinned' && typeof value === 'boolean','pinned');
    return value;
  }
  function bookmark(owner,row) {
    const who = binding(owner,row);
    check(positive(row.bookmark_id) && positive(row.version) && typeof row.title === 'string' &&
      typeof row.description === 'string' && typeof row.is_pinned === 'boolean' &&
      Array.isArray(row.labels) && row.labels.every(label => typeof label === 'string') &&
      !row.is_public && !row.shared && !row.is_shared, 'row');
    // Labels are a read-only projection, not mutation fields.
    return freeze({...who, bookmark_id:row.bookmark_id, version:row.version, title:row.title,
      url:address(row.url), description:row.description, is_pinned:row.is_pinned, labels:freeze([...row.labels]),
      create_time:timestamp(row.create_time), modify_time:timestamp(row.modify_time)});
  }
  function pull(owner,data,after=0) {
    const who = binding(owner,data);
    check(data.member_id === who.member_id && Array.isArray(data.bookmarks) && Array.isArray(data.removed) &&
      data.bookmarks.length + data.removed.length <= 100 && typeof data.has_more === 'boolean' &&
      Number.isSafeInteger(after) && after >= 0 && Number.isSafeInteger(data.cursor) && data.cursor >= after,'page');
    const bookmarks = data.bookmarks.map(row => bookmark(owner,row));
    const removed = [...data.removed];
    const ids = bookmarks.map(row => row.bookmark_id).concat(removed);
    check(removed.every(positive) && new Set(ids).size === ids.length &&
      (ids.length ? data.cursor > after : data.cursor === after && !data.has_more) &&
      bookmarks.every((row,i) => row.version > (i ? bookmarks[i-1].version : after) && row.version <= data.cursor),'cursor');
    return freeze({...who, bookmarks:freeze(bookmarks), removed:freeze(removed), cursor:data.cursor, has_more:data.has_more});
  }
  function prepare(owner,input,base=null) {
    const who = binding(owner,input), kind = input.kind, create = kind === 'create';
    check(opID(input.op_id) && typeof kind === 'string' && (create || has(field,kind)),'operation');
    const fields = create ? ['url','title','description','is_pinned'] : [field[kind]];
    const allowed = ['member_id','epoch','op_id','kind',...fields];
    const op = {member_id:who.member_id, op_id:input.op_id, kind};
    if (create) {
      check(base === null,'base');
    } else {
      base = bookmark(owner,base);
      allowed.push('bookmark_id','base_version');
      check((!has(input,'bookmark_id') || input.bookmark_id === base.bookmark_id) &&
        (!has(input,'base_version') || input.base_version === base.version),'base');
      op.bookmark_id = base.bookmark_id;
      op.base_version = base.version;
    }
    check(Object.keys(input).every(key => allowed.includes(key)),'fields');
    for (const name of fields) {
      if (create && name === 'is_pinned' && !has(input,name)) op[name] = false;
      else if (create && name === 'description' && !has(input,name)) op[name] = '';
      else op[name] = normalize(name,input[name]);
    }
    return freeze({...who, op:freeze(op), base, rebased:false});
  }
  function validate(owner,entry) {
    binding(owner,entry);
    check(entry.member_id === owner.member_id && entry.epoch === owner.epoch &&
      entry.op?.member_id === owner.member_id && !has(entry.op,'epoch') && typeof entry.rebased === 'boolean' &&
      (entry.base === null || (entry.base?.member_id === owner.member_id && entry.base.epoch === owner.epoch)), 'owner');
    const prepared = prepare(owner,entry.op,entry.base);
    check(Object.keys(prepared.op).every(key => prepared.op[key] === entry.op[key]),'operation');
    return prepared;
  }
  function receipt(owner,entry,ack) {
    const {op,base} = validate(owner,entry);
    const who = binding(owner,ack);
    check(ack.member_id === who.member_id && ack.op_id === op.op_id && positive(ack.bookmark_id) &&
      positive(ack.version) && typeof ack.replayed === 'boolean', 'receipt');
    if (base) {
      const key = field[op.kind];
      check(ack.bookmark_id === base.bookmark_id && (ack.version > base.version ||
        (ack.version === base.version && op[key] === base[key])), 'receipt');
    }
    return freeze({...who, op_id:op.op_id, bookmark_id:ack.bookmark_id, version:ack.version, replayed:ack.replayed});
  }
  function resolve(owner,entry,body,newOpID) {
    const {op,base} = validate(owner,entry);
    binding(owner,body);
    check(body.code === 409,'conflict');
    // An existing URL can belong to a shared/public row that must not be exposed.
    // Retain the local draft; never reinterpret create as update or upsert.
    if (!base && body.reason === 'duplicate_url') return freeze({action:'conflict',reason:'duplicate_url',current:null});
    check(base && body.reason === 'version_conflict','conflict');
    const current = bookmark(owner,body.current);
    check(current.bookmark_id === base.bookmark_id && current.version > base.version,'current');
    const key = field[op.kind];
    if (current.url !== base.url) return freeze({action:'conflict',current});
    if (current[key] === op[key]) return freeze({action:'settled',current});
    if (entry.rebased || current[key] !== base[key]) return freeze({action:'conflict',current});
    // Change id only on confirmed non-overlapping conflict, not on a lost ACK.
    check(opID(newOpID) && newOpID !== op.op_id,'operation');
    const next = prepare(owner,{kind:op.kind,op_id:newOpID,[key]:op[key]},current);
    return freeze({action:'retry',current,entry:freeze({...next,rebased:true})});
  }

  const api = freeze({pull,prepare,receipt,resolve});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else host.BookStarkBookmarkDomain = api;
})(globalThis);
