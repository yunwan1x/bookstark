
"use strict";
// Run with: node tools/qr-studio/tests/vcard-qr.cjs [candidateWebDir] [releasedWebDir].
// Uses Node's VM for the real page handlers; @napi-rs/canvas and pngjs for real images.
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { createCanvas, Image, loadImage } = require("@napi-rs/canvas");
const { PNG } = require("pngjs");

const sha = b => crypto.createHash("sha256").update(b).digest("hex");
const [candidate = path.resolve(__dirname, "../web"), baseline] = process.argv.slice(2);
const probeTag = ["button", "input", "textarea", "select", "div", "span", "strong", "p", "main", "section"];
const nativeImageSource = Object.getOwnPropertyDescriptor(Image.prototype, "src");

function launch(dir) {
  const load = key => fs.readFileSync(path.join(dir, key), "utf8");
  const html = load("index.html"), app = load("app.js"), engine = load("qr-engine.js");
  assert.match(html, /<script src="qr-engine\.js"><\/script>\s*<script src="app\.js"><\/script>/);
  const nodes = new Map(), groups = new Map(), urls = new Map(), downloads = [];
  let sequence = 0;
  function element(attrs = {}) {
    const classes = new Set((attrs.class || "").split(/\s+/));
    const listeners = new Map();
    const e = {
      value: attrs.value || "", checked: "checked" in attrs, style: {}, textContent: "", children: [],
      dataset: Object.fromEntries(Object.entries(attrs).filter(([k]) => k.startsWith("data-"))
        .map(([k,v]) => [k.slice(5),v])),
      classList: {
        add: k => classes.add(k), remove: k => classes.delete(k),
        toggle: (k, v = !classes.has(k)) => v ? classes.add(k) : classes.delete(k)
      },
      addEventListener(k, f) { listeners.set(k, [...(listeners.get(k) || []), f]); },
      appendChild(c) { this.children.push(c); },
      remove() {},
      click() { if (!this.disabled) return this.onclick?.({target:this}); },
      fire(k) { for (const f of listeners.get(k) || []) f({target:this}); }
    };
    return e;
  }
  for (const token of html.matchAll(/<([a-z][a-z0-9-]*)\b([^<>]*)>/gi)) {
    if (!probeTag.includes(token[1])) continue;
    const attrs = Object.fromEntries([...token[2].matchAll(/\b([\w-]+)(?:="([^"]*)")?/g)]
      .map(m => [m[1], m[2] ?? ""]));
    const e = element(attrs);
    if (attrs.id) nodes.set(attrs.id, e);
    for (const c of (attrs.class || "").split(/\s+/)) groups.set("." + c, [...(groups.get("." + c) || []), e]);
  }
  function fixtureImage() {
    const image = new Image();
    Object.defineProperty(image, "src", {
      set(url) {
        const blob = urls.get(url);
        if (!blob) return queueMicrotask(() => image.onerror?.(new Error("Missing synthetic image")));
        blob.arrayBuffer().then(buffer => nativeImageSource.set.call(image, Buffer.from(buffer)))
          .catch(error => image.onerror?.(error));
      }
    });
    return image;
  }
  const document = {
    getElementById: id => nodes.get(id) || null,
    querySelectorAll: selector => groups.get(selector) || [],
    body: element(), addEventListener() {},
    createElement(tag) {
      if (tag === "canvas") {
        const c = createCanvas(2, 2);
        c.toBlob = (cb, type) => queueMicrotask(() => cb(new Blob([c.toBuffer(type)], {type})));
        return c;
      }
      const el = element();
      if (tag === "a") el.click = () => downloads.push({name:el.download, blob:urls.get(el.href)});
      return el;
    }
  };
  const window = {};
  const context = vm.createContext({
    document, window, Image: fixtureImage, TextEncoder, TextDecoder, Uint8ClampedArray, Blob,
    URL: {
      createObjectURL(blob) { const url = "blob:synthetic:" + ++sequence; urls.set(url, blob); return url; },
      revokeObjectURL: url => urls.delete(url)
    },
    setTimeout() {}, clearTimeout() {}, console
  });
  vm.runInContext(engine, context, {filename:"qr-engine.js"});
  vm.runInContext(app, context, {filename:"app.js"});
  const $ = id => {
    const el = document.getElementById(id);
    assert.ok(el, "Missing real element " + id);
    return el;
  };
  function click(selector, key, val) {
    const control = document.querySelectorAll(selector).find(e => e.dataset[key] === val);
    assert.ok(control, "Missing real control " + [selector,key,val].join(":"));
    control.click();
  }
  function set(id, val) {
    $(id).value = val;
    $(id).fire("input");
  }
  function check(id, checked) {
    $(id).checked = checked;
    $(id).fire("change");
  }
  const bytes = async id => {
    const initial = downloads.length;
    await $(id).click();
    assert.equal(downloads.length,initial + 1, id + " did not download exactly once");
    const {name,blob} = downloads.at(-1);
    assert.ok(blob instanceof Blob);
    return {name,type:blob.type,buffer:Buffer.from(await blob.arrayBuffer())};
  };
  async function scan(kind) {
    const out = await bytes(kind === "svg" ? "btnDownloadSvg" : "btnDownloadPng");
    let pixels, width, height;
    if (kind === "svg") {
      assert.equal(out.name,"qrcode.svg");
      assert.equal(out.type,"image/svg+xml;charset=utf-8");
      const modules = Number(out.buffer.toString().match(/viewBox="0 0 (\d+)/)[1]);
      width=height=modules*10;
      const c=createCanvas(width,height), g=c.getContext("2d");
      g.drawImage(await loadImage(out.buffer),0,0,width,height);
      pixels=g.getImageData(0,0,width,height).data;
    } else {
      assert.match(out.name,/^qr-.+\.png$/);
      assert.equal(out.type,"image/png");
      const png = PNG.sync.read(out.buffer);
      ({width,height}=png);
      assert.deepEqual([width,height],[2048,2048]);
      pixels = new Uint8ClampedArray(png.data);
    }
    const qr = window.QREngine.decodeRGBA(pixels,width,height);
    assert.ok(qr?.data, "Could not actually scan the " + kind + " image");
    return {payload:qr.data,sha256:sha(out.buffer),bytes:out.buffer.length};
  }
  return {$,click,set,check,bytes,scan,downloads,appHash:sha(app),engineHash:sha(engine)};
}

// Decode vCard values without losing structure. A backslash must pair with a
// defined escape; unescaped semicolons delimit components, not company text.
function textParts(text, structured = false) {
  const parts=[""];
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(ch==="\\"){
      const token=text[++i];
      assert.ok(["\\",";",",","n","N"].includes(token), "Unexpected vCard escape");
      parts[parts.length-1] += token === "n" || token === "N" ? "\n" : token;
    } else if (structured && ch === ";") parts.push("");
    else {
      assert.notEqual(ch,",","Unescaped comma changes the interpretation of text");
      if (!structured) assert.notEqual(ch,";","Unescaped semicolon in a text value");
      parts[parts.length-1]+=ch;
    }
  }
  return parts;
}
function parseCard(payload, exactLineEnd=true) {
  if(exactLineEnd) {
    assert.ok(payload.endsWith("\r\n"));
    assert.doesNotMatch(payload.replace(/\r\n/g,""), /[\r\n]/);
  }
  const rows=payload.trimEnd().split(/\r?\n/);
  assert.equal(rows.shift(),"BEGIN:VCARD");
  assert.equal(rows.shift(),"VERSION:3.0");
  assert.equal(rows.pop(),"END:VCARD");
  const props=new Map();
  for(const row of rows) {
    const colon=row.indexOf(":");
    assert.ok(colon>0);
    const key=row.slice(0,colon);
    assert.ok(!props.has(key),"Duplicate or split property: "+key);
    props.set(key,row.slice(colon+1));
  }
  return props;
}
function enterCard(app,fields) {
  app.click(".type-pill","type","vcard");
  for(const k of ["Name","Org","Title","Phone","Email","Url"]) app.set("inVc"+k,fields[k]??"");
}
function zipNames(b) {
  const end=b.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));assert.ok(end>=0);
  let i=b.readUInt32LE(end+16);
  return Array.from({length:b.readUInt16LE(end+10)},()=>{
    assert.equal(b.readUInt32LE(i),0x02014b50);
    const l=b.readUInt16LE(i+28), name=b.subarray(i+46,i+46+l).toString("utf8");
    i+=46+l+b.readUInt16LE(i+30)+b.readUInt16LE(i+32);
    return name;
  });
}

async function main(){
  const app=launch(candidate);
  app.click(".dot-opt","dot","square");
  app.check("inUseGrad",false);
  app.check("inShowCard",false);
  const cases=[];
  enterCard(app,{Name:"林测试",Org:"河岸工作室",Title:"设计师",Phone:"+86 010 12345678",Email:"qr.test+label@example.test",Url:"https://example.test/normal"});
  let scan=await app.scan("svg"), props=parseCard(scan.payload);
  assert.equal(props.get("FN"),"林测试");
  assert.deepEqual(textParts(props.get("N"),true),["","林测试","","",""]);
  assert.deepEqual(textParts(props.get("ORG"),true),["河岸工作室"]);
  assert.equal(props.get("EMAIL"),"qr.test+label@example.test");
  assert.equal(props.get("TEL;TYPE=CELL"),"+86 010 12345678");
  assert.equal(props.get("URL"),"https://example.test/normal");
  cases.push(["plain vCard; fixed CRLF and original contact properties",scan.sha256]);

  enterCard(app,{Name:"Test Name",Org:"Studio River; Arts Ltd."});
  scan=await app.scan("svg");props=parseCard(scan.payload);
  assert.equal(props.get("ORG"),"Studio River\\; Arts Ltd.");
  assert.deepEqual(textParts(props.get("ORG"),true),["Studio River; Arts Ltd."]);
  assert.equal(app.$("cardSubLabel").textContent,"Studio River; Arts Ltd.");
  cases.push(["reported company semicolon; plain preview, one ORG component",scan.sha256]);

  const special={Name:"赵,测试;Name\\Desk",Org:"Studio; West, Lab\\North",Title:"研究一\r\n分组二\n分组三\r分组四\\n;稿,待",
    Phone:"+86 010 12345678",Email:'"a,b;c"@example.test',Url:"https://example.test/a;b,c?q=x,y;z"};
  enterCard(app,special);
  const svg=await app.scan("svg"), png=await app.scan("png");
  assert.equal(png.payload,svg.payload);
  props=parseCard(png.payload);
  assert.deepEqual([...props.keys()],["FN","N","ORG","TITLE","TEL;TYPE=CELL","EMAIL","URL"]);
  assert.deepEqual(textParts(props.get("FN")),[special.Name]);
  assert.deepEqual(textParts(props.get("N"),true),["",special.Name,"","",""]);
  assert.deepEqual(textParts(props.get("ORG"),true),[special.Org]);
  assert.deepEqual(textParts(props.get("TITLE")),[special.Title.replace(/\r\n|\r/g,"\n")]);
  assert.deepEqual(textParts(props.get("EMAIL")),[special.Email]);
  assert.equal(props.get("TEL;TYPE=CELL"),special.Phone);
  assert.equal(props.get("URL"),special.Url);
  cases.push(["round-trip mixed slash/comma/semicolon/CRLF/CR/LF; fixed N components; original URL and phone; SVG and PNG",svg.sha256,png.sha256]);

  // Text inputs are single-line in HTML; check the serializer keeps TEL/URL
  // single-line even when a future source supplies those values with CR/LF.
  enterCard(app,{Name:"Test Name",Phone:"+1 202\r\n 555 0100",Url:"https://example.test/a\rb"});
  props=parseCard((await app.scan("svg")).payload);
  assert.equal(props.get("TEL;TYPE=CELL"),"+1 202 555 0100");
  assert.equal(props.get("URL"),"https://example.test/ab");
  assert.equal(props.size,4);
  cases.push(["TEL/URL preserve non-TEXT format without adding line breaks"]);

  enterCard(app,{});
  props=parseCard((await app.scan("svg")).payload);
  assert.deepEqual([...props],[["FN","联系人"],["N",";联系人;;;"]]);
  cases.push(["empty optional attributes omitted; default contact unchanged"]);

  app.click(".type-pill","type","text");app.set("inText","pure text: a;b,c\\d\n第二行");
  assert.equal((await app.scan("svg")).payload,"pure text: a;b,c\\d\n第二行");
  app.click(".type-pill","type","url");app.set("inUrl","https://example.test/a;b,c?q=x,y;z");
  assert.equal((await app.scan("svg")).payload,"https://example.test/a;b,c?q=x,y;z");
  app.click(".type-pill","type","mail");app.set("inMsgKind","mailto");app.set("inMsgTo","note@example.test");app.set("inMsgBody","a;b,c");
  assert.equal((await app.scan("svg")).payload,"mailto:note@example.test?subject=a%3Bb%2Cc");
  cases.push(["text + URL + mailto modes retain their own format"]);

  app.click(".type-pill","type","wifi");
  app.click(".logo-opt","logo","none");
  app.set("inWifiSsid","Demo;Net,West");app.set("inWifiAuth","WPA");app.set("inWifiPass","example;value");
  assert.equal((await app.scan("svg")).payload,"WIFI:T:WPA;S:Demo\\;Net\\,West;P:example\\;value;;");
  cases.push(["Wi-Fi escaping unchanged"]);

  app.click(".type-pill","type","text");app.set("inText","x".repeat(5000));
  assert.equal(app.$("btnDownloadSvg").disabled,true);assert.equal(app.$("btnDownloadPng").disabled,true);
  const n=app.downloads.length;app.$("btnDownloadSvg").click();await app.$("btnDownloadPng").click();
  assert.equal(app.downloads.length,n);
  cases.push(["overlong preview still cannot export stale QR"]);

  app.click(".mode-btn","mode","batch");
  app.set("batchInput","Team,one\nTeam,two\nTeam_2,three");
  const batch=await app.bytes("btnBatchZip");
  assert.equal(batch.type,"application/zip");
  assert.deepEqual(zipNames(batch.buffer),["Team.png","Team_3.png","Team_2.png"]);
  cases.push(["old batch filename collision behavior preserved"]);

  let old=null;
  if(baseline){
    const previous=launch(baseline);
    previous.click(".dot-opt","dot","square");
    previous.check("inUseGrad",false);previous.check("inShowCard",false);
    enterCard(previous,{Name:"Test Name",Org:"Studio River; Arts Ltd."});
    const before=await previous.scan("svg");
    const org=parseCard(before.payload,false).get("ORG");
    assert.deepEqual(textParts(org,true),["Studio River"," Arts Ltd."]);
    old={appSha256:previous.appHash,legacySplit:org,svgSha256:before.sha256};
  }
  console.log(JSON.stringify({appSha256:app.appHash,engineSha256:app.engineHash,old,cases},null,2));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
