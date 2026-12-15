'use strict';
require('./repo-root.cjs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = name => fs.readFileSync(name, 'utf8');
const reader = read('templates/share_view.html');
const editor = read('static/js/editor.js');

function source(file, name) {
    const start = file.search(new RegExp('^ +function ' + name + '\\(', 'm'));
    assert.ok(start >= 0, name);
    const indent = file.slice(start).match(/^ +/)[0];
    const end = file.indexOf('\n' + indent + '}\n', start);
    assert.ok(end > start, name);
    return file.slice(start, end + indent.length + 2);
}

function makeTabs(prefix, first, mode) {
    const elements = {};
    const document = {
        activeElement: null,
        addEventListener(type, fn) { this[type] = fn; },
        getElementById(id) { return elements[id] || null; }
    };
    const list = {
        hasAttribute(key) { return key === 'data-panel-tabs'; },
        querySelectorAll() { return controls; }
    };
    const controls = [first, 'outline'].filter(Boolean).map(name => {
        const id = prefix + 'tab-' + name;
        const panel = prefix + 'panel-' + name;
        elements[panel] = {
            classList:{toggle(_, active){ this.active = active; }},
            contains(element) { return this.child === element; }
        };
        return elements[id] = {
            id, attrs:{}, hidden:false,
            classList:{toggle(_, active) { this.active = active; }},
            getAttribute(key) { return this.attrs[key]; },
            setAttribute(key, value) { this.attrs[key] = value; },
            getClientRects() { return [1]; },
            closest(selector) { return selector.startsWith('button') ? this : list; },
            focus() { document.activeElement = this; },
            scrollIntoView() {},
            click() { env[mode](name); }
        };
    });
    const env = {
        document, IS_BOOK: first === 'tree', shareType: first === 'tree' ? 'book' : 'blog',
        _shareReaderDocType: 'markdown', _shareOutlineAvailable: true,
        currentMarkdown: '', renderOutline() {}, extractHeadings() {},
        localStorage: {setItem(name, val) { this[name] = val; }}
    };
    env.window = env;
    vm.runInNewContext(read('static/js/tab-url.js'), env);
    vm.runInNewContext(source(editor, 'switchSidebarTab') + '\n' +
        ['switchShareTab', 'switchBookTab', 'setShareOutlineAvailable'].map(fn => source(reader, fn)).join('\n'), env);
    const check = name => {
        const tab = elements[prefix + 'tab-' + name];
        assert.deepEqual(controls.filter(c => c.tabIndex === 0), [tab]);
        assert.deepEqual(controls.filter(c => c.attrs['aria-selected'] === 'true'), [tab]);
        assert.deepEqual(controls.filter(c => c.classList.active), [tab]);
        assert.equal(document.activeElement, tab);
        assert.ok(elements[prefix + 'panel-' + name].classList.active);
    };
    const press = key => document.keydown({key, target: document.activeElement, preventDefault() {}});
    return {env, controls, check, press};
}

test('book editor, shared book, and shared notes use the same keyboard model', () => {
    for (const [prefix, first, mode] of [['','tree','switchSidebarTab'],['share-','tree','switchBookTab'],['share-','meta','switchShareTab']]) {
        const {env, controls, check, press} = makeTabs(prefix, first, mode);
        controls[0].focus();
        controls[0].click();
        check(first);
        for (const [key, result] of [['ArrowRight','outline'],['Home',first],['ArrowLeft','outline'],['ArrowRight',first],['End','outline']]) {
            press(key);
            check(result);
        }
        if (prefix) {
            env.setShareOutlineAvailable(false);
            assert.equal(controls[1].hidden, true);
            check(first);
            press('ArrowRight');
            check(first);
            env.setShareOutlineAvailable(true);
            press('End');
            check('outline');
        }
    }
});

test('single-tab article cannot overwrite the saved choice in a book', () => {
    const {env, controls, check, press} = makeTabs('', null, 'switchSidebarTab');
    env.localStorage.bookstark_sidebar_tab = 'tree';
    controls[0].focus();
    controls[0].click();
    press('ArrowLeft');
    check('outline');
    assert.equal(env.localStorage.bookstark_sidebar_tab, 'tree');
});
