const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = name => fs.readFileSync(path.resolve(__dirname, '../../static/js/', name), 'utf8');

test('Task deep links load once; later date changes, retries and tab returns still refresh', async () => {
  const notes = source('notes.js');
  const methods = ['init', 'switchTab'].map(name => {
    const i = notes.indexOf('NotesApp.prototype.' + name + ' = function(');
    assert.ok(i >= 0);
    return notes.slice(i, notes.indexOf('\n};', i) + 3);
  });
  const changes = [], events = {}, alerts = [];
  const noop = () => {};
  const nodes = {};
  const get = id => ['taskQuickContent','taskModalContent','taskQuickCreate','taskQuickAIButton','taskModalAIButton'].includes(id)
    ? null : nodes[id] ||= {value:'', style:{}, classList:{toggle:noop}, addEventListener:noop, setAttribute:noop};
  const document = {getElementById:get, querySelectorAll:()=>[], addEventListener(k,f){events[k]=f;}};
  const window = {location:{search:'?tab=tasks'}, BookStarkTabURL:{get:()=> 'tasks',set:noop}, __:k=>k};
  const BSDialog = window.BSDialog = {toast:msg=>alerts.push(msg)};
  const context = vm.createContext({window, document, URLSearchParams, BSDialog,
    csrfFetch:async url=>{
      changes.push(url);
      if(changes.length===1) throw new Error('offline');
      return {ok:true,json:async()=>({code:0,data:[]})};
    }
  });
  vm.runInContext(source('tasks.js'), context);
  vm.runInContext('function NotesApp() {}\n' + methods.join('\n'), context);
  const app = window.notesApp = Object.assign(new context.NotesApp(), {
    activeTab:'notes', selectedDate:null, _notesLoaded:true, renderCalendar:noop,
    renderSidebarStats:noop, renderMobileStrip:noop, renderLabels:noop, renderMobileTags:noop,
    _initTagInputs:noop, bindEvents:noop, _handleUrlId:noop, _loadTagGroupState:noop,
    updateLabelUI:noop, updateMobileFilterBtn:noop
  });
  app.init();
  events.DOMContentLoaded();
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(changes, ['/api/tasks?parent_id=0&page_size=100']);
  assert.deepEqual(alerts, ['offline']);
  await window.BookStarkTasks.reload();
  assert.equal(changes.length, 2);
  assert.equal(changes[0], changes[1]);
  app.selectedDate='2026-12-12';
  await window.BookStarkTasks.setDate(app.selectedDate, {reload:true});
  app.switchTab('notes');
  app.switchTab('tasks');
  assert.equal(changes.length, 4);
  assert.match(changes[2], /date=2026-12-12/);
  assert.equal(changes[2], changes[3]);
});
