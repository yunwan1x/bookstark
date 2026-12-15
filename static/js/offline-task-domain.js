// Pure adapter for private top-level tasks only. No clock, storage or transport.
// Bind the authenticated owner/epoch before the request and recheck on commit.
// Persist the whole prepared entry locally. Only its .op is a wire payload.
(function (host) {
  'use strict';
  const freeze = Object.freeze;
  const oneField = freeze({content:'content', due_date:'due_date', set_done:'done'});
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const check = (ok, code) => { if (!ok) throw new Error(code); };
  const opID = x => typeof x === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(x);
  function binding(owner, input) {
    check(record(owner) && positive(owner.member_id) && typeof owner.epoch === 'string' &&
      owner.epoch.trim() && record(input), 'task-owner');
    check((!has(input, 'member_id') || input.member_id === owner.member_id) &&
      (!has(input, 'epoch') || input.epoch === owner.epoch), 'task-owner');
    return {member_id:owner.member_id, epoch:owner.epoch};
  }

  function calendar(date) {
    check(typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date), 'task-date');
    const d = new Date(date+'T00:00:00Z');
    check(Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === date, 'task-date');
    return d;
  }
  // Supply the user's local calendar day at authoring, NOT at reconnection.
  function defaultDue(today) {
    const date = calendar(today);
    date.setUTCDate(date.getUTCDate() + 7);
    check(date.getUTCFullYear() <= 9999, 'task-date');
    return date.toISOString().slice(0, 10);
  }
  function timestamp(s) {
    check(typeof s === 'string' &&
      /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(s) &&
      Number.isFinite(Date.parse(s)), 'task-time');
    calendar(s.slice(0,10));
    return s;
  }
  function task(owner, row) {
    const who = binding(owner, row);
    check(positive(row.task_id) && positive(row.version) && typeof row.content === 'string' &&
      typeof row.done === 'boolean' && (!has(row,'parent_id') || row.parent_id === 0) &&
      (!has(row,'topic_id') || row.topic_id === 0), 'task-row');
    // Legacy clients accepted a blank date or any YYYY-MM-DD. Keep even
    // impossible calendar days verbatim on read: never roll one into another
    // month, stall an entire page or send it back as an unrelated mutation.
    // normalize() still requires a valid day for every new date assignment.
    check(typeof row.due_date === 'string' && /^(?:\d{4}-\d{2}-\d{2})?$/.test(row.due_date), 'task-date');
    return freeze({...who, task_id:row.task_id, version:row.version, content:row.content, done:row.done,
      due_date:row.due_date, complete_time:row.complete_time === null ? null : timestamp(row.complete_time),
      create_time:timestamp(row.create_time), modify_time:timestamp(row.modify_time)});
  }

  // Accept the .data of a successful pull. Do not advance a cursor on error.
  function pull(owner, data, after = 0) {
    const who = binding(owner, data);
    check(data.member_id === who.member_id && Array.isArray(data.tasks) && Array.isArray(data.removed) &&
      data.tasks.length + data.removed.length <= 100 && typeof data.has_more === 'boolean' &&
      Number.isSafeInteger(after) && after >= 0 && Number.isSafeInteger(data.cursor) && data.cursor >= after,
      'task-page');
    const tasks = data.tasks.map(row => task(owner, row));
    const removed = [...data.removed];
    const ids = tasks.map(t => t.task_id).concat(removed);
    check(removed.every(positive) && ids.length === new Set(ids).size &&
      (ids.length ? data.cursor > after : data.cursor === after && !data.has_more) &&
      tasks.every((t, i) => t.version > (i ? tasks[i-1].version : after) && t.version <= data.cursor),
      'task-cursor');
    return freeze({...who, tasks:freeze(tasks), removed:freeze(removed), cursor:data.cursor, has_more:data.has_more});
  }

  function normalize(name, value) {
    if (name === 'content') {
      check(typeof value === 'string' && value.length <= 16384 && !/[\ud800-\udfff]/u.test(value), 'task-content');
      const points = Array.from(value);
      let first = 0, end = points.length;
      while (first < end && /\p{White_Space}/u.test(points[first])) first++;
      while (end > first && /\p{White_Space}/u.test(points[end-1])) end--;
      check(end > first && end - first <= 1000, 'task-content');
      return points.slice(first, end).join('');
    }
    if (name === 'due_date') calendar(value);
    else check(name === 'done' && typeof value === 'boolean', 'task-done');
    return value;
  }
  function prepare(owner, input, base = null) {
    const who = binding(owner, input), kind = input.kind, create = kind === 'create';
    check(opID(input.op_id) && typeof kind === 'string' && (create || has(oneField, kind)), 'task-operation');
    const fields = create ? ['content','due_date','done'] : [oneField[kind]];
    const allowed = ['op_id','member_id','epoch','kind', ...fields];
    const op = {member_id:who.member_id, op_id:input.op_id, kind};
    if (!create) {
      base = task(owner, base);
      allowed.push('task_id', 'base_version');
      check((!has(input,'task_id') || input.task_id === base.task_id) &&
        (!has(input,'base_version') || input.base_version === base.version), 'task-base');
      op.task_id = base.task_id;
      op.base_version = base.version;
    } else check(base === null, 'task-base');
    check(Object.keys(input).every(key => allowed.includes(key)), 'task-fields');
    for (const field of fields) {
      op[field] = create && field === 'done' && !has(input,'done') ? false : normalize(field, input[field]);
    }
    return freeze({...who, op:freeze(op), base, rebased:false});
  }

  // Stale outbox rows cannot be rebound implicitly to a new member or login.
  function validate(owner, entry) {
    binding(owner, entry);
    check(entry.member_id === owner.member_id && entry.epoch === owner.epoch &&
      entry.op?.member_id === owner.member_id && !has(entry.op, 'epoch') && typeof entry.rebased === 'boolean' &&
      (entry.base === null || (entry.base?.member_id === owner.member_id && entry.base.epoch === owner.epoch)),
      'task-owner');
    return prepare(owner, entry.op, entry.base);
  }
  function receipt(owner, entry, ack) {
    const {op, base} = validate(owner, entry);
    const who = binding(owner, ack);
    check(ack.member_id === who.member_id && ack.op_id === op.op_id && positive(ack.task_id) &&
      positive(ack.version) && typeof ack.replayed === 'boolean', 'task-receipt');
    if (base) {
      const field = oneField[op.kind];
      check(ack.task_id === base.task_id && (ack.version > base.version ||
        (ack.version === base.version && op[field] === base[field])), 'task-receipt');
    }
    return freeze({...who, op_id:op.op_id, task_id:ack.task_id, version:ack.version, replayed:ack.replayed});
  }

  // Only a confirmed 409 version conflict can change op_id; a lost ACK must
  // replay the unchanged entry. Conflicts stay linked to ONE task, never create.
  function resolve(owner, entry, body, newOpID) {
    const {op, base} = validate(owner, entry);
    binding(owner, body);
    check(base && body.code === 409 && body.reason === 'version_conflict', 'task-conflict');
    const current = task(owner, body.current);
    check(current.task_id === base.task_id && current.version > base.version, 'task-current');
    const field = oneField[op.kind];
    if (current[field] === op[field]) return freeze({action:'settled', current});
    if (entry.rebased || current[field] !== base[field]) return freeze({action:'conflict', current});
    check(opID(newOpID) && newOpID !== op.op_id, 'task-operation');
    const next = prepare(owner, {kind:op.kind, op_id:newOpID, [field]:op[field]}, current);
    return freeze({action:'retry', current, entry:freeze({...next, rebased:true})});
  }

  const api = freeze({defaultDue, pull, prepare, receipt, resolve});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else host.BookStarkTaskDomain = api;
})(globalThis);
