'use strict';
require('./repo-root.cjs');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// No network or Chromium required. Exercise the shipped control, not a second
// implementation of its range logic. Browser tests cover layout and real DOM.
function setup(lang = 'zh-CN') {
    const document = {documentElement:{lang}};
    const jobs = [];
    function element(tagName) {
        return {
            tagName:tagName.toUpperCase(), children:[], attrs:{}, dataset:{},
            classList:{add() {}}, isConnected:true,
            setAttribute(k,v){this.attrs[k]=String(v);},
            hasAttribute(k){return Object.hasOwn(this.attrs,k);},
            append(el){this.children.push(el);},
            focus(){document.activeElement=this;},
            replaceChildren(...nodes){
                if (this.children.includes(document.activeElement)) document.body.focus();
                this.children.forEach(el=>el.isConnected=false);
                this.children=nodes;
            }
        };
    }
    const host = element('div');
    document.body = element('body');
    document.body.focus();
    document.createElement = element;
    document.getElementById = id=>id==='pager'?host:null;
    const env = {document, window:{}, requestAnimationFrame:fn=>jobs.push(fn)};
    vm.runInNewContext(fs.readFileSync('static/js/pagination.js','utf8'),env);
    return {host,document,render:(...args)=>env.window.renderPagination('pager',...args),
        flush:()=>jobs.splice(0).forEach(job=>job())};
}

test('compact and regular navigation always include both ends and exactly one current page', () => {
    const {render,host}=setup();
    for (const opts of [{compact:true},{},{maxVisible:4},{maxVisible:7}]) {
        for (const total of [2,3,4,5,6,20,55,100]) {
            for (let page=1; page<=total; page++) {
                render(page,total,()=>assert.fail(),opts);
                const buttons=host.children.filter(n=>n.tagName==='BUTTON');
                const numbers=buttons.filter(n=>!n.dataset.step);
                assert.ok(numbers.length<=(opts.maxVisible || (opts.compact ? 3 : 5)));
                assert.equal(numbers[0].dataset.page,1);
                assert.equal(numbers.at(-1).dataset.page,total);
                assert.ok(numbers.every((el,i)=>!i||el.dataset.page>numbers[i-1].dataset.page));
                const current=numbers.filter(el=>el.attrs['aria-current']==='page');
                assert.equal(current.length,1);
                assert.equal(current[0].dataset.page,page);
                current[0].onclick();
                assert.equal(buttons[0].disabled,page===1);
                assert.equal(buttons.at(-1).disabled,page===total);
                assert.ok(buttons.every(el=>el.attrs['aria-label']&&el.type==='button'));
            }
        }
    }
    render(1,1,()=>assert.fail());
    assert.equal(host.children.length,0);
});

test('rerender restores the keyboard step or current boundary and respects other focus', () => {
    const {render,host,document,flush}=setup('en');
    const calls=[];
    function show(n){render(n,3,value=>{calls.push(value);show(value);});}
    show(1);
    assert.equal(host.children[0].attrs['aria-label'],'Previous');
    host.children[0].onclick();
    host.children.at(-1).focus();
    document.activeElement.onclick();flush();
    assert.equal(document.activeElement.dataset.step,'next');
    document.activeElement.onclick();flush();
    assert.equal(document.activeElement.attrs['aria-current'],'page');
    const outside=document.createElement('input');
    host.children[0].focus();document.activeElement.onclick();outside.focus();flush();
    assert.equal(document.activeElement,outside);
    assert.deepEqual(calls,[2,3,2]);
    render(1,2,()=>{}, {showCount:true,totalItems:39});
    assert.equal(host.children.at(-1).textContent,'39 items total');
});
