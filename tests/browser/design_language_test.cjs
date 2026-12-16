'use strict';
require('./repo-root.cjs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = file => fs.readFileSync(file, 'utf8');

test('only opted-in panel lists handle lateral / Home / End keys; modifiers remain free', () => {
    const listeners = {};
    let focus, moves = 0;
    const env = {window:{},document:{addEventListener(key, handler){listeners[key]=handler;}}};
    vm.runInNewContext(read('static/js/tab-url.js'),env);
    const list = {hasAttribute:key=>key==='data-panel-tabs',querySelectorAll:()=>tabs};
    const tabs = ['a','b','c','d','e'].map(id=>({
        id, hidden:id==='c', disabled:id==='d', attrs:{},
        getAttribute(key){return this.attrs[key];},
        setAttribute(key,value){this.attrs[key]=value;},
        getClientRects(){return [1];},
        closest(selector){return selector.startsWith('button') ? this : list;},
        classList:{toggle(_,value){this.active=value;}},
        focus(){focus=this;}, scrollIntoView(){},
        click(){moves++;tabs.forEach(el=>env.window.BookStarkTabs.setSelected(el,el===this));}
    }));
    const press=(key,modifiers={})=>listeners.keydown({key,target:focus,preventDefault(){},...modifiers});
    focus=tabs[0];
    for(const [key,id] of [['End','e'],['ArrowRight','a'],['ArrowRight','b'],['ArrowRight','e'],['ArrowLeft','b'],['Home','a']]){
        press(key);
        assert.equal(focus.id,id);
        assert.deepEqual(tabs.filter(t=>t.tabIndex===0&&t.classList.active&&t.attrs['aria-selected']==='true'),[focus]);
    }
    press('ArrowRight',{ctrlKey:true});press('Enter');press('Tab');
    list.hasAttribute=()=>false;press('End');
    assert.equal(moves,6);
});

test('shared actions and pagination have one owner; navigation links and filters remain distinct',()=>{
    const components=read('static/css/components.css');
    assert.equal((components.match(/^\.bs-btn \{/gm)||[]).length,1);
    for(const name of ['base','index','editor_common']){
        const html=read('templates/'+name+'.html');
        assert.doesNotMatch(html,/^\s*\.bs-btn \{/m);
        assert.match(html,/components\.css|template "head-assets"/);
    }
    const bookmarks=read('static/js/bookmarks.js');
    assert.match(bookmarks,/renderPagination\('bm-pagination'/);
    assert.doesNotMatch(bookmarks,/function getPageRange|function renderPagination/);
    assert.match(read('static/js/admin-news.js'),/renderPagination\('newsPagination'/);
    const feed=read('templates/public_feed.html');
    for(const direction of ['Prev','Next']){
        assert.ok(feed.includes('href="{{.'+direction+'URL}}" rel="'+direction.toLowerCase()+'"'));
    }
    const search=read('templates/search.html');
    assert.match(search,/id="search-tabs" role="group"/);
    assert.equal((search.match(/class="search-tab(?: active)?" aria-pressed=/g)||[]).length,9);
    assert.doesNotMatch(read('templates/notes.html'),/<span class="filter-chip[ "]/);
});

test('every tab in migrated lists names a real and reciprocal panel',()=>{
    const files=['notes','profile','admin_system','admin_news','tool_publish_select'];
    const all=files.map(name=>read('templates/'+name+'.html')).join('\n');
    function attribute(tag,name){return tag.match(new RegExp(' '+name+'="([^"]*)"'))?.[1];}
    const buttons=all.match(/<button [^>]*role="tab"[^>]*>/g);
    const panels=all.match(/<(?:section|div) [^>]*role="tabpanel"[^>]*>/g);
    for (const name of files) {
        const markup=read('templates/'+name+'.html');
        assert.ok((markup.match(/<button [^>]*role="tab"[^>]*>/g)||[]).length >= 2, name+' should keep its tab list');
    }
    assert.equal(panels.length,buttons.length);
    for(const tag of buttons){
        const id=attribute(tag,'id'),panel=attribute(tag,'aria-controls');
        assert.ok(id&&panel,tag);
        assert.equal(attribute(tag,'type'),'button');
        assert.equal(panels.filter(p=>attribute(p,'id')===panel&&attribute(p,'aria-labelledby')===id).length,1,id);
        if(attribute(tag,'aria-selected')==='false')assert.equal(attribute(tag,'tabindex'),'-1');
    }
});

test('account forms submit once, focus local errors and keep server failures form-wide', () => {
    const src = read('templates/auth_feedback.html').split('<script>')[1].split('</script>')[0];
    const hidden = new Set();
    const target = (name) => ({
        id: name, attrs: {}, disabled: false,
        classList: { add: () => hidden.add(name), remove: () => hidden.delete(name) },
        setAttribute(key, value) { this.attrs[key] = value; },
        removeAttribute(key) { delete this.attrs[key]; },
        focus() { document.activeElement = this; },
    });
    const field = target('account'), submit = target('submit'), error = target('error');
    const listeners = {};
    const form = {
        querySelector: () => submit, querySelectorAll: () => [field],
        addEventListener: (type, fn) => { listeners[type] = fn; },
    };
    const document = {
        querySelector: () => form, getElementById: key => ({account: field, error})[key],
        body: {}, activeElement: null,
    };
    const ui = vm.runInNewContext(src + '\nauthFeedback', {document});
    ui.report('Required', 'account');
    assert.equal(document.activeElement, field);
    assert.equal(field.attrs['aria-describedby'], 'error');
    assert.equal(field.attrs['aria-invalid'], 'true');
    listeners.input();
    assert.equal(field.attrs['aria-invalid'], undefined);
    assert.ok(hidden.has('error'));
    ui.busy(true);
    assert.ok(ui.pending() && submit.disabled);
    assert.equal(submit.attrs['aria-busy'], 'true');
    ui.report('Try again');
    assert.equal(document.activeElement, field);
    assert.equal(field.attrs['aria-invalid'], undefined);
    ui.busy(false);
    assert.equal(ui.pending(), false);
    for (const name of ['login', 'register']) {
        const template = read('templates/' + name + '.html');
        assert.match(template, /<form [^>]*data-auth-form method="post"[^>]*onsubmit="event.preventDefault\(\);/);
        assert.match(template, /id="error" role="alert"/);
        assert.match(template, /authFeedback\.pending\(\)[\s\S]*?authFeedback\.busy\(true\)[\s\S]*?finally\s*\{\s*authFeedback\.busy\(false\)/);
        assert.doesNotMatch(template, /onclick="do(Login|Register)\(\)"|key\s*===\s*'Enter'/);
    }
});

test('invitation fields and message agree even when registration config resolves immediately', async () => {
    const template = read('templates/register.html');
    const call = template.indexOf('\ninitInviteCode();');
    assert.ok(call > template.indexOf('window.__I18N_MESSAGES =') && template.includes('/static/js/i18n.js'));
    const code = template.slice(template.indexOf('var inviteCodeEnabled'), template.indexOf('async function doRegister'));
    for (const enabled of [false, true]) {
        const fields = {
            'reg-invite-code': {}, 'invite-code-wrap': {style:{display:'none'}},
            'reg-notice': {textContent:'approval'},
        };
        const scope = {
            document: {getElementById: key => fields[key]},
            fetch: async () => ({json: async () => ({data: {invite_code_enabled: enabled}})}),
            window: {__I18N_MESSAGES: {'auth.register.notice.invite': 'invite'}},
        };
        vm.runInNewContext(read('static/js/i18n.js'), scope);
        await vm.runInNewContext(code + '\ninitInviteCode()', scope);
        assert.equal(fields['reg-invite-code'].required, enabled);
        assert.equal(fields['invite-code-wrap'].style.display, enabled ? '' : 'none');
        assert.equal(fields['reg-notice'].textContent, enabled ? 'invite' : 'approval');
    }
});
