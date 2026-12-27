'use strict';

const fs = require('node:fs/promises');
const resumeKey = 'resume_layout_studio_draft_v1';
const section = key => `[data-resume-section="content${key}Section"]`;
const upload = async (page, button, file) => {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click(button)]);
  await chooser.setFiles(file);
};
const jsonFile = data => ({name:'复核.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(data))});
async function download(page, target) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(target)]);
  return fs.readFile(await file.path());
}
async function resumeFormat(page, format) {
  await page.click('#exportMenuBtn');
  await page.check(`#workspaceExport [value="${format}"]`);
}
async function resumeBackup(page) {
  await resumeFormat(page, 'json');
  return JSON.parse(await download(page, '#workspaceRunExport'));
}
async function savedName(page, name) {
  await page.waitForFunction(([key, name]) => JSON.parse(localStorage.getItem(key))?.fields.name === name, [resumeKey, name]);
}
async function toast(page, assert, message) {
  await page.waitForFunction(message => document.querySelector('#toastText')?.textContent.includes(message), message);
  assert.ok(await page.isVisible('#toast'), message);
}

async function importCards(page, payload) {
  await upload(page, '#flowImportJson', jsonFile(payload));
  await page.waitForFunction(() => !document.querySelector('#jsonFileInput').value);
}
const cardRow = (page, name) => page.locator('#flowCards button').filter({hasText:name});
const cardRatio = page => page.getAttribute('#flowEditRatios [aria-pressed=true]', 'data-ratio');
async function cardExport(page, button) {
  await page.click('#flowContinue');
  if (!await page.isVisible(button)) await page.click('#flow-export summary');
  return download(page, button);
}
const cardJson = async page => JSON.parse(await cardExport(page, '#flowExportJson')).state;

const handKey = 'bookstark.handwrite.state.v1';
async function handReady(page) {
  await page.waitForSelector('#btnExportMain:enabled', {timeout:15000});
  await page.locator('#pageImg').evaluate(image => image.decode());
}
async function handOpen(page, open, text='课堂 A') {
  await page.addInitScript(([key, text]) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({text,fileName:'课堂笔记'}));
  }, [handKey, text]);
  await open();
  await handReady(page);
}
async function handExport(page, kind) {
  await page.click('#btnExportMenu');
  return download(page, `#exportMenu [data-export=${kind}]`);
}

module.exports = {
  11: {tool:'resume-studio', name:'简历工程错选文件后找回原稿', async check({page, assert, open, offline, online, step, review}) {
    await open();
    let backup;
    await step('填写基本资料并下载可读的工程备份', async () => {
      await page.click(section('Profile'));
      await page.fill('#nameInput', '备份稿');
      await page.fill('#titleInput', '数据产品经理');
      backup = await resumeBackup(page);
      assert.equal(backup.fields.name, '备份稿');
      assert.equal(backup.fields.title, '数据产品经理');
      await page.fill('#nameInput', '现用稿');
      await savedName(page, '现用稿');
    });
    await offline();
    await step('断网误选别的工具数据和错误字段，保留在编内容', async () => {
      await page.click(section('Import'));
      for (const invalid of [{cards:[]}, {fields:{name:['坏字段']}}, {fields:{name:'混入',summary: {}}}]) {
        await upload(page, '#workspaceImportJson', jsonFile(invalid));
        await page.waitForFunction(() => document.querySelector('#jsonFileInput').value === '');
        assert.match(await page.textContent('#toastText'), /无法读取/);
        assert.ok(await page.isVisible('#toast'));
        assert.equal(await page.inputValue('#nameInput'), '现用稿');
        assert.equal(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).fields.name, resumeKey), '现用稿');
      }
      await review();
    });
    await step('离线重选刚下载的工程并检查资料', async () => {
      await upload(page, '#workspaceImportJson', jsonFile(backup));
      await toast(page, assert, 'JSON 已读取');
      await savedName(page, '备份稿');
    });
    await online();
    await step('联网重开验证恢复的姓名和职位', async () => {
      await page.reload();
      await page.click(section('Profile'));
      assert.equal(await page.inputValue('#nameInput'), '备份稿');
      assert.equal(await page.inputValue('#titleInput'), '数据产品经理');
    });
  }},
  12: {tool:'resume-studio', name:'头像与工程混合导入的损坏图片恢复', async check({page, assert, open, offline, online, step, review}) {
    await open();
    const photo = {name:'头像.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRTkAAAAASUVORK5CYII=', 'base64')};
    const goPhoto = async () => {
      await page.click('.workspace-more summary');
      await page.click('.workspace-more [data-panel=photo]');
    };
    let backup;
    await step('为作者上传本地头像，导出含图工程', async () => {
      await page.click(section('Profile'));
      await page.fill('#nameInput', '林澄');
      await goPhoto();
      await upload(page, '#uploadPhotoBtn', photo);
      await toast(page, assert, '照片已导入');
      backup = await resumeBackup(page);
      assert.match(backup.photo, /^data:image\/png;base64,/);
    });
    await offline();
    await step('离线导入头像损坏的工程，原姓名和头像应同时保留', async () => {
      await page.click(section('Import'));
      await upload(page, '#workspaceImportJson', jsonFile({...backup, fields:{...backup.fields, name:'错误稿'}, photo:'data:image/png;base64,YWJj'}));
      await toast(page, assert, '无法读取');
      assert.equal(await page.inputValue('#nameInput'), '林澄');
      assert.equal(await page.getAttribute('#photoPreviewImg','src'), backup.photo);
    });
    await step('离线直接重选坏图后可移除并重新上传同名文件', async () => {
      await goPhoto();
      await upload(page, '#uploadPhotoBtn', {...photo, buffer:Buffer.from('bad')});
      await toast(page, assert, '照片无法读取');
      assert.equal(await page.inputValue('#photoFileInput'), '');
      assert.equal(await page.getAttribute('#photoPreviewImg','src'), backup.photo);
      await review();
      await page.click('#removePhotoBtn');
      assert.equal(await page.getAttribute('#photoPreviewImg','src'), null);
      await upload(page, '#uploadPhotoBtn', photo);
      await toast(page, assert, '照片已导入');
      await page.waitForFunction(([k,p]) => JSON.parse(localStorage.getItem(k))?.photo === p, [resumeKey, backup.photo]);
    });
    const nextDraft = {fields:{...backup.fields,name:'最新署名'},photo:null};
    const delayed = async (button,file,stage='decode') => {
      await page.evaluate(stage => {
        delete window.finishRead;
        if (stage === 'decode') {
          const NativeImage = window.Image;
          window.Image = function() {
            window.Image = NativeImage;
            const image = new NativeImage();
            image.addEventListener('load',event => {
              event.stopImmediatePropagation();
              window.finishRead = () => image.onload();
            });
            return image;
          };
        } else {
          const read = File.prototype.text;
          File.prototype.text = async function() {
            File.prototype.text = read;
            const text = await read.call(this);
            await new Promise(resolve => { window.finishRead = resolve; });
            return text;
          };
        }
      },stage);
      await upload(page,button,file);
      await page.waitForFunction(() => typeof window.finishRead === 'function');
    };
    const release = previous => page.evaluate(async previous => {
      (previous || window.finishRead)();
      await new Promise(requestAnimationFrame);
    },previous);
    const checkAuthor = async (photoUrl, name='最新署名') => {
      assert.equal(await page.inputValue('#nameInput'),name);
      assert.equal(await page.getAttribute('#photoPreviewImg','src'),photoUrl);
      assert.equal(await page.evaluate(k => JSON.parse(localStorage.getItem(k)).fields.name, resumeKey),name);
    };
    await step('离线先读带图工程，后选的无图稿不受旧解码或旧错误影响', async () => {
      await page.click(section('Import'));
      await delayed('#workspaceImportJson',jsonFile(backup));
      await upload(page,'#workspaceImportJson',jsonFile(nextDraft));
      await savedName(page,'最新署名');
      await release();
      await checkAuthor(null);
      await delayed('#workspaceImportJson',jsonFile({cards:[]}), 'text');
      const failedRead = await page.evaluateHandle(() => window.finishRead);
      const newerFile = jsonFile({...nextDraft,fields:{...nextDraft.fields,name:'重选稿'}});
      await delayed('#workspaceImportJson',{...newerFile,name:'第二次.json'},'text');
      await release(failedRead);
      await failedRead.dispose();
      assert.ok((await page.inputValue('#jsonFileInput')).endsWith('第二次.json'));
      assert.equal(await page.textContent('#toastText'),'JSON 已读取');
      await release();
      await savedName(page,'重选稿');
      await checkAuthor(null,'重选稿');
    });
    await step('头像和工程交替读取，两种顺序都保留最后选择', async () => {
      await goPhoto();
      await delayed('#uploadPhotoBtn',photo);
      await page.click(section('Import'));
      await upload(page,'#workspaceImportJson',jsonFile(nextDraft));
      await savedName(page,'最新署名');
      await release();
      await checkAuthor(null);
      await delayed('#workspaceImportJson',jsonFile(backup));
      await goPhoto();
      await upload(page,'#uploadPhotoBtn',photo);
      await toast(page,assert,'照片已导入');
      await release();
      await checkAuthor(backup.photo);
      assert.equal(await page.inputValue('#jsonFileInput'),'');
      await page.waitForFunction(([k,p]) => JSON.parse(localStorage.getItem(k))?.photo === p,[resumeKey,backup.photo]);
    });
    await online();
    await step('重开后用新导出工程交叉核对图文', async () => {
      await page.reload();
      await page.waitForSelector('#photoPreviewImg[src]', {state:'attached'});
      const saved = await resumeBackup(page);
      assert.equal(saved.photo, backup.photo);
      assert.equal(saved.fields.name, '最新署名');
    });
    await step('仅本地草稿含坏图时保住正文，提示补图后可继续保存', async () => {
      await page.evaluate(k => {
        const draft = JSON.parse(localStorage.getItem(k));
        draft.photo = 'data:image/png;base64,YWJj';
        draft.fields.summary = '仅存于本地的简介';
        localStorage.setItem(k,JSON.stringify(draft));
      },resumeKey);
      await page.reload();
      await page.waitForFunction(() => document.querySelector('#statusDraft').textContent.includes('已恢复草稿'));
      await page.click(section('Profile'));
      await checkAuthor(null);
      assert.match(await page.textContent('#toastText'),/已恢复草稿.*头像/);
      assert.ok(await page.isVisible('#toast'));
      await page.fill('#nameInput','恢复后的署名');
      await savedName(page,'恢复后的署名');
      await page.reload();
      await page.click(section('Summary'));
      assert.equal(await page.inputValue('#summaryInput'),'仅存于本地的简介');
      await checkAuthor(null,'恢复后的署名');
    });
  }},
  13: {tool:'resume-studio', name:'取景框完整可见，移除后忽略迟到的照片', async check({page, assert, open, offline, online, step, review}) {
    await page.addInitScript(() => {
      const read = FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL = function(file) {
        if (file.name !== 'slow.svg') return read.call(this, file);
        window.resumeRead = () => read.call(this, file);
        this.addEventListener('loadend', () => {window.finishedRead = true;});
      };
    });
    await open();
    const sample = name => ({name, mimeType:'image/svg+xml', buffer:Buffer.from(
      '<svg width="120" height="140" xmlns="http://www.w3.org/2000/svg"><rect width="120" height="140" fill="#216fa8"/><circle cx="60" cy="70" r="34" fill="#ffd167"/></svg>'
    )});
    const checkCrop = async () => {
      const crop = await page.locator('#cropPreview').boundingBox();
      const host = await page.locator('#photoPreview').boundingBox();
      assert.ok(crop.y >= host.y && crop.y+crop.height <= host.y+host.height, JSON.stringify({crop,host}));
      assert.ok(crop.x >= host.x && crop.x+crop.width <= host.x+host.width);
      assert.equal(await page.locator('#cropCanvas').evaluate(c => c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[0]), 255);
    };
    const openPhoto = async () => {
      await page.click('.workspace-more summary');
      await page.click('.workspace-more [data-panel=photo]');
    };
    await step('上传几何图形并核对完整取景框', async () => {
      await openPhoto();
      await upload(page, '#uploadPhotoBtn', sample('原件.svg'));
      await page.waitForSelector('#photoPreviewImg[src]');
      await checkCrop();
    });
    await offline();
    await step('断网切换形状和最大缩放，预览不盖住标题', async () => {
      for (const shape of ['square','circle']) {
        await page.selectOption('#photoShapeSelect', shape);
        await page.press('#photoScaleInput','End');
        await checkCrop();
      }
      assert.equal(await page.textContent('#photoScaleTag'), '220%');
      await review();
    });
    await step('移除时第二张仍在读取，完成后检查导出工程没有头像', async () => {
      await upload(page, '#uploadPhotoBtn', sample('slow.svg'));
      await page.click('#removePhotoBtn');
      await page.evaluate(() => window.resumeRead());
      await page.waitForFunction(() => window.finishedRead);
      const saved = await resumeBackup(page);
      assert.equal(saved.photo, null);
      assert.equal(await page.getAttribute('#photoPreviewImg','src'), null);
      await upload(page, '#uploadPhotoBtn', sample('重选.svg'));
      await toast(page, assert, '照片已导入');
    });
    await online();
    await step('重选后重开核对圆形、缩放和像素', async () => {
      await page.waitForFunction(k => JSON.parse(localStorage.getItem(k))?.photoShape === 'circle' && JSON.parse(localStorage.getItem(k))?.photo, resumeKey);
      await page.reload();
      await openPhoto();
      await page.waitForSelector('#photoPreviewImg[src]');
      assert.equal(await page.inputValue('#photoShapeSelect'), 'circle');
      assert.equal(await page.inputValue('#photoScaleInput'), '220');
      await checkCrop();
    });
  }},
  14: {tool:'resume-studio', name:'撤销后立即改稿与重做分支', async check({page, assert, open, offline, online, step, review, device}) {
    await open();
    const historyKey = async key => {
      await page.focus(section('Profile'));
      await page.keyboard.press(key);
    };
    await step('填写两版姓名并用键盘撤销', async () => {
      await page.click(section('Profile'));
      for (const name of ['第一版','第二版']) {
        await page.fill('#nameInput', name);
        await savedName(page, name);
      }
      await historyKey('Control+z');
      assert.equal(await page.inputValue('#nameInput'), '第一版');
      assert.ok(await page.isEnabled('#redoBtn'));
    });
    await offline();
    await step('断网时重新录入，草稿写入前按重做不可覆盖新分支', async () => {
      await page.fill('#nameInput', '独立署名');
      await historyKey('Control+Shift+z');
      assert.equal(await page.inputValue('#nameInput'), '独立署名');
      assert.ok(await page.isDisabled('#redoBtn'));
      await savedName(page, '独立署名');
    });
    await step('离线往返两版并检查重做栈到头时的状态', async () => {
      if (device === 'desktop') {
        for (const id of ['undoBtn','redoBtn','themeBtn','fullscreenBtn','toolbarRefreshBtn']) {
          assert.ok(await page.isVisible('#' + id + ' svg'));
        }
        await page.click('#undoBtn');
      } else await historyKey('Control+z');
      assert.equal(await page.inputValue('#nameInput'), '第一版');
      if (device === 'desktop') await page.click('#redoBtn');
      else await historyKey('Control+Shift+z');
      assert.equal(await page.inputValue('#nameInput'), '独立署名');
      assert.ok(await page.isDisabled('#redoBtn'));
      await review();
    });
    await online();
    await step('重开后栈已清空，导出最新作者', async () => {
      await page.reload();
      assert.ok(await page.isDisabled('#undoBtn'));
      assert.equal((await resumeBackup(page)).fields.name, '独立署名');
    });
  }},
  15: {tool:'resume-studio', name:'导出检查锁定编辑，取消后修订并交付 ATS', async check({page, assert, open, offline, online, step, review}) {
    await open();
    await step('填写作者，进入 PDF 导出前检查', async () => {
      await page.click(section('Profile'));
      await page.fill('#nameInput', '顾玥 & 团队');
      await savedName(page, '顾玥 & 团队');
      await resumeFormat(page,'pdf');
      await page.click('#workspaceRunExport');
      assert.match(await page.textContent('#exportPreflightTitle'), /PDF/);
      assert.ok(await page.isVisible('#exportPreflightModal'));
    });
    await offline();
    await step('断网在检查框里误按撤销并尝试移出焦点，再取消', async () => {
      await page.keyboard.press('Control+z');
      assert.equal(await page.inputValue('#nameInput'), '顾玥 & 团队');
      await page.focus('#nameInput');
      assert.ok(await page.locator('#exportPreflightModal').evaluate(el => el.contains(document.activeElement)));
      await page.keyboard.press('Escape');
      await page.waitForSelector('#exportPreflightModal',{state:'hidden'});
      assert.equal(await page.evaluate(() => document.activeElement.id), 'exportMenuBtn');
    });
    await step('修订简介，离线下载 ATS 并读取 HTML 结构', async () => {
      await page.click(section('Summary'));
      await page.fill('#summaryInput','团队规模 < 40 人 & 年增长 30%');
      await resumeFormat(page,'ats');
      await page.click('#workspaceRunExport');
      assert.match(await page.textContent('#exportPreflightTitle'), /ATS/);
      await review();
      const html = (await download(page,'#continueExportPreflightBtn')).toString();
      assert.match(html, /<h1>顾玥 &amp; 团队<\/h1>/);
      assert.match(html, /团队规模 &lt; 40 人 &amp; 年增长 30%/);
    });
    await online();
    await step('重开验证导出未改写原文', async () => {
      await page.reload();
      await page.click(section('Summary'));
      assert.equal(await page.inputValue('#summaryInput'), '团队规模 < 40 人 & 年增长 30%');
      assert.equal(await page.inputValue('#nameInput'), '顾玥 & 团队');
    });
  }},
  16: {tool:'knowledge-cards', name:'卡片库缺失选中编号时恢复各卡尺寸', async check({page, assert, open, offline, online, step, review}) {
    const cards = [{id:'one', title:'横幅', presentation:{ratio:'wide'}}, {id:'two', title:'竖屏', presentation:{ratio:'story'}}];
    await open();
    await step('导入只有各卡尺寸且选中编号已失效的旧库', async () => {
      await page.click('#flowLibrary');
      await importCards(page, {cards, selectedId:'已移除'});
      assert.equal(await page.locator('#flowCards button').count(), 2);
      assert.match(await page.textContent('#flowImportStatus'), /已导入/);
    });
    await offline();
    await step('离线先改第二张，再看第一张的比例和预览', async () => {
      await cardRow(page,'竖屏').click();
      assert.equal(await cardRatio(page), 'story');
      await page.fill('#flowBody','屏幕说明');
      await page.click('#flowLibrary');
      await cardRow(page,'横幅').click();
      assert.equal(await cardRatio(page), 'wide');
      assert.ok(await page.locator('#flowEditCanvas').evaluate(c => c.width > c.height));
      await review();
    });
    await step('离线下载卡库文件，核对两张的设置与修改', async () => {
      const saved = await cardJson(page);
      assert.deepEqual(saved.cards.map(c => c.presentation.ratio), ['wide','story']);
      assert.equal(saved.cards[1].body,'屏幕说明');
    });
    await online();
    await step('联网重开并反向切卡', async () => {
      await page.reload();
      await page.click('#flowLibrary');
      for (const card of cards) {
        await cardRow(page,card.title).click();
        assert.equal(await cardRatio(page),card.presentation.ratio);
        await page.click('#flowLibrary');
      }
    });
  }},
  17: {tool:'knowledge-cards', name:'更换内容库时隔离旧图层与角标', async check({page, assert, open, offline, online, step, review}) {
    await open();
    let privateLibrary;
    await step('载入带图层和角标的稿件，下载工程备份', async () => {
      await page.click('#flowLibrary');
      await importCards(page, {
        cards:[{title:'内部评审'}], cornerMeta:'custom', cornerText:'小组编号7',
        freeTexts:[{text:'内部标记8',x:0.2,y:0.2}]
      });
      await cardRow(page, '内部评审').click();
      privateLibrary = await cardJson(page);
      assert.equal(privateLibrary.freeTexts[0].text,'内部标记8');
      assert.equal(privateLibrary.cornerText,'小组编号7');
    });
    await offline();
    await step('断网导入没有样式的纯文字库，检查新导出的完整 JSON', async () => {
      await page.click('#flowLibrary');
      await importCards(page, {cards:[{title:'公开讲义',body:'第七讲'}]});
      await cardRow(page,'公开讲义').click();
      assert.equal(await page.inputValue('#flowBody'),'第七讲');
      await review();
      const saved = await cardJson(page);
      assert.deepEqual(saved.freeTexts,[]);
      assert.doesNotMatch(JSON.stringify(saved), /小组编号7|内部标记8|内部评审/);
    });
    await step('离线重新载入备份，确保有意带入的图层仍可恢复', async () => {
      await page.click('#flowLibrary');
      await importCards(page, {state:privateLibrary});
      await cardRow(page,'内部评审').click();
      const restored = await cardJson(page);
      assert.equal(restored.freeTexts[0].text,'内部标记8');
      assert.equal(restored.cornerText,'小组编号7');
    });
    await online();
    await step('重开验证最近一次导入的内容库', async () => {
      await page.reload();
      await page.click('#flowLibrary');
      assert.deepEqual(await page.locator('#flowCards strong').allTextContents(), ['内部评审']);
    });
  }},
  18: {tool:'knowledge-cards', name:'读库期间返回编辑并保留新稿', async check({page, assert, open, offline, online, step, review}) {
    await page.addInitScript(() => {
      const read = FileReader.prototype.readAsText;
      FileReader.prototype.readAsText = function(file) {
        if (file.name !== 'slow.json') return read.call(this,file);
        window.allowImport = () => new Promise(resolve => {
          this.addEventListener('loadend', () => resolve(), {once:true});
          read.call(this,file);
        });
      };
    });
    await open();
    await step('从我的卡片发起一次较慢的导入', async () => {
      await page.click('#flowLibrary');
      await importCards(page, {cards:[{title:'正在修改',body:'老内容'}]});
      assert.equal(await cardRow(page,'正在修改').count(),1);
      await upload(page, '#flowImportJson', {...jsonFile({cards:[{title:'迟到的库'}]}),name:'slow.json'});
      await page.waitForFunction(() => typeof window.allowImport === 'function');
    });
    await offline();
    await step('离线打开现有稿件改写正文，然后让旧导入完成', async () => {
      await cardRow(page,'正在修改').click();
      await page.fill('#flowBody','修改后的第二段');
      await page.evaluate(() => window.allowImport());
      assert.equal(await page.inputValue('#flowBody'),'修改后的第二段');
      await page.click('#flowLibrary');
      assert.deepEqual(await page.locator('#flowCards strong').allTextContents(), ['正在修改']);
      await review();
    });
    await step('离线检查导出内容和输入框一致', async () => {
      await cardRow(page,'正在修改').click();
      const saved = await cardJson(page);
      assert.equal(saved.cards[0].body,'修改后的第二段');
      assert.equal(await page.inputValue('#jsonFileInput'),'');
    });
    await online();
    await step('重开后主动重新导入其他库仍可成功', async () => {
      await page.reload();
      await page.click('#flowLibrary');
      assert.equal(await cardRow(page,'正在修改').count(),1);
      await importCards(page, {cards:[{title:'正常导入'}]});
      assert.deepEqual(await page.locator('#flowCards strong').allTextContents(), ['正常导入']);
    });
  }},
  19: {tool:'knowledge-cards', name:'缺题与多行备注的 Markdown 交付', async check({page, assert, open, offline, online, step, review}) {
    await open();
    await step('打开只有库名的笔记，补充来源和多段备注', async () => {
      await page.click('#flowLibrary');
      await importCards(page, {cards:[{name:'讲义索引', body:'目录'}, {title:null, body:'补录章节'}]});
      await cardRow(page,'讲义索引').click();
      assert.equal(await page.inputValue('#flowTitle'), '');
      await page.fill('#flowAuthor','本地讲义');
      await page.click('#flowForm summary');
      await page.fill('#flowNote','第一条\n\n第二条');
    });
    await offline();
    await step('断网下载 Markdown，核对标题回退和引用范围', async () => {
      const md = (await cardExport(page, '#flowExportMarkdown')).toString();
      assert.match(md, /^## 1\. 讲义索引$/m);
      assert.match(md, /^## 2\. 未命名内容$/m);
      assert.match(md, /本地讲义/);
      assert.match(md, /> [^\n]+第一条\n> *\n> 第二条/);
      assert.doesNotMatch(md,/undefined|null/);
      await review();
    });
    await step('离线补题再次交付，标题优先且库名不变', async () => {
      await page.click('#flowBackToEdit');
      await page.fill('#flowTitle','讲义正文');
      const md = (await cardExport(page, '#flowExportMarkdown')).toString();
      assert.match(md,/^## 1\. 讲义正文$/m);
      assert.match(md,/补录章节/);
    });
    await online();
    await step('重开库名定位卡片，核实备注空行保留', async () => {
      await page.reload();
      await page.click('#flowLibrary');
      await cardRow(page,'讲义索引').click();
      assert.equal(await page.inputValue('#flowTitle'),'讲义正文');
      assert.equal(await page.inputValue('#flowNote'),'第一条\n\n第二条');
    });
  }},
  20: {tool:'knowledge-cards', name:'空库后重新选模并交付横幅 PNG', async check({page, assert, open, offline, online, step, review, device}) {
    await open();
    const edit = '[data-flow-step=edit]';
    const start = async () => {
      await page.locator('#flowTemplates button').first().click();
      await page.click('#flowUseTemplate');
    };
    await step('选模板创建卡片，离开编辑前确认步骤已激活', async () => {
      await start();
      await page.fill('#flowTitle','上次讲座');
      await page.click('#flowLibrary');
      assert.ok(await page.isEnabled(edit));
      assert.equal(await cardRow(page,'上次讲座').count(),1);
    });
    await offline();
    await step('高级编辑中连续导入空库和正常库，重新启用当前卡步骤', async () => {
      await cardRow(page,'上次讲座').click();
      await page.click('#flowOpenAdvanced');
      await page.click(device === 'desktop' ? '#app [data-panel=export]' : '[data-mobile-sheet=export]');
      const importAdvanced = async cards => {
        await upload(page, '#importJsonBtn', jsonFile({cards}));
        await page.waitForFunction(() => !document.querySelector('#jsonFileInput').value);
      };
      await importAdvanced([]);
      assert.ok(await page.isDisabled(edit));
      assert.ok(await page.isDisabled('[data-flow-step=export]'));
      await importAdvanced([{title:'恢复讲座', body:'第二次导入'}]);
      assert.ok(await page.isEnabled(edit));
      assert.ok(await page.isEnabled('[data-flow-step=export]'));
      if (device !== 'desktop') await page.click('#mobileSheetCloseBtn');
      await page.click(edit);
      assert.equal(await page.inputValue('#flowBody'), '第二次导入');
      if (device === 'desktop') {
        await page.click('#flowOpenAdvanced');
        await page.click('#deleteCardBtn');
        assert.ok(await page.isDisabled(edit));
        await page.click('#emptyNewCardBtn');
        await page.fill('#newCardNameInput','现场新建');
        await page.click('#newCardForm [type=submit]');
        assert.ok(await page.isEnabled(edit));
        assert.ok(await page.isEnabled('[data-flow-step=export]'));
        assert.match(await page.textContent('#cardList .active'), /现场新建/);
      }
      await page.click('#flowLibrary');
    });
    await step('离线换成空库，确认旧卡的编辑和导出入口一起停用', async () => {
      await importCards(page, {cards:[]});
      assert.ok(await page.isVisible('#flowLibraryEmpty'));
      assert.ok(await page.isDisabled(edit));
      assert.ok(await page.isDisabled('[data-flow-step=export]'));
      await review();
    });
    await step('搜索无结果后重新选模，离线交付实际横幅文件', async () => {
      await page.click('#flowNewCard');
      await page.fill('#flowSearch','本地无匹配735');
      assert.ok(await page.isVisible('#flowSearchEmpty'));
      assert.ok(await page.isDisabled('#flowUseTemplate'));
      await page.fill('#flowSearch','');
      await start();
      assert.equal(await page.inputValue('#flowTitle'),'');
      await page.fill('#flowTitle','新讲座');
      await page.click('#flowEditRatios [data-ratio=wide]');
      await page.click('#flowContinue');
      await page.selectOption('#flowExportScale','1');
      const png = await download(page,'#flowExportPng');
      assert.equal(png.toString('ascii',1,4),'PNG');
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1600,900]);
    });
    await online();
    await step('重新打开只有新建卡片，尺寸正确', async () => {
      await page.reload();
      await page.click('#flowLibrary');
      assert.deepEqual(await page.locator('#flowCards strong').allTextContents(), ['新讲座']);
      await cardRow(page,'新讲座').click();
      assert.equal(await cardRatio(page),'wide');
    });
  }},
  21: {tool:'handwrite', name:'多页笔记导出中翻页，保持文件名和像素一致', async check({page, assert, open, offline, online, step, review}) {
    const content = Array.from({length:45}, (_,i) => '课堂记录 ' + (i+1)).join('\n');
    await handOpen(page, open, content);
    let reference;
    await step('生成多页真实笔迹并下载第一页作为核对样本', async () => {
      assert.ok(await page.isEnabled('#btnNext'));
      reference = await handExport(page,'png');
      assert.equal(reference.toString('ascii',1,4),'PNG');
      assert.deepEqual([reference.readUInt32BE(16),reference.readUInt32BE(20)],[1654,2339]);
    });
    await offline();
    await step('离线故意延迟一次编码，翻至第二页后再完成下载', async () => {
      await page.evaluate(() => {
        const encode = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function(...args) {
          HTMLCanvasElement.prototype.toBlob = encode;
          window.finishImage = () => encode.apply(this,args);
        };
      });
      await page.click('#btnExportMenu');
      await page.click('[data-export=png]');
      await page.waitForFunction(() => typeof window.finishImage === 'function');
      await page.click('#btnNext');
      assert.match(await page.textContent('#pageLabel'),/2 *\//);
      const [file] = await Promise.all([page.waitForEvent('download'),page.evaluate(() => window.finishImage())]);
      assert.match(file.suggestedFilename(),/第1页\.png$/);
      assert.ok(reference.equals(await fs.readFile(await file.path())));
      assert.match(await page.textContent('#toast'),/第 1 页/);
      await review();
    });
    await step('离线再导出第二页，内容不同且能退回首页', async () => {
      const second = await handExport(page,'png');
      assert.ok(!second.equals(reference));
      await page.click('#btnPrev');
      assert.ok(await page.isDisabled('#btnPrev'));
    });
    await online();
    await step('联网后整册 PDF 仍包含多页', async () => {
      const pdf = (await download(page,'#btnExportMain')).toString('latin1');
      assert.match(pdf,/^%PDF-/);
      assert.ok((pdf.match(/\/Type\s*\/Page\b/g) || []).length > 1);
    });
  }},
  22: {tool:'handwrite', name:'图片编码失败后保留预览并真正重试', async check({page, assert, open, offline, online, step, review}) {
    await handOpen(page,open);
    let preview;
    await step('改稿并生成新的单页预览', async () => {
      await page.click('[data-view=editor]:visible');
      await page.fill('#textInput','复习 12');
      await page.click('#btnRenderNow');
      await handReady(page);
      preview = await page.getAttribute('#pageImg','src');
      assert.ok(preview.startsWith('blob:'));
    });
    await offline();
    await step('离线模拟编码器返回空结果，核对错误提示和导出状态', async () => {
      await page.evaluate(() => {
        const encode = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function(callback) {
          HTMLCanvasElement.prototype.toBlob = encode;
          callback(null);
          window.attempted = true;
        };
      });
      const downloads = [];
      page.on('download', file => downloads.push(file.suggestedFilename()));
      await page.click('#btnExportMenu');
      await page.click('[data-export=png]');
      await page.waitForFunction(() => window.attempted);
      assert.match(await page.textContent('#toast'),/PNG.*失败/);
      const notice = await page.locator('#toast').boundingBox();
      const tabs = await page.locator('[data-view=editor]:visible').boundingBox();
      assert.ok(notice.y >= tabs.y + tabs.height);
      assert.equal(await page.getAttribute('#pageImg','src'),preview);
      assert.ok(await page.isEnabled('#btnExportMenu'));
      assert.deepEqual(downloads,[]);
      await review();
    });
    await step('离线原页重试 PNG 并检查 ZIP 中的文件名', async () => {
      const png = await handExport(page,'png');
      assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1654,2339]);
      const zip = await handExport(page,'zip');
      assert.equal(zip.readUInt32LE(),0x04034b50);
      assert.ok(zip.includes(Buffer.from('课堂笔记_page_01.jpg')));
    });
    await online();
    await step('重开仍可导出改写后的单页 PDF', async () => {
      await page.reload();
      await handReady(page);
      assert.equal(await page.inputValue('#textInput'),'复习 12');
      const pdf = await download(page, '#btnExportMain');
      assert.ok(pdf.includes(Buffer.from('/Count 1')));
    });
  }},
  23: {tool:'handwrite', name:'渲染中断后的部分页清理和重新生成', async check({page, assert, open, offline, online, step, review}) {
    await page.addInitScript(() => {
      window.Worker = class extends Worker {
        addEventListener(type, listener, ...options) {
          if (type !== 'message') return super.addEventListener(type,listener,...options);
          return super.addEventListener(type,event => {
            if (window.interruptOutput && event.data.type === 'done') {
              window.interruptOutput = false;
              listener({data:{type:'error',jobId:event.data.jobId,message:'模拟中断'}});
            } else listener(event);
          }, ...options);
        }
      };
    });
    await handOpen(page,open);
    await step('从正常成品进入编辑并更改文稿', async () => {
      await page.click('[data-view=editor]:visible');
      await page.fill('#textInput','重新写一遍 B');
      assert.ok(await page.isDisabled('#btnExportMain'));
      await page.evaluate(() => { window.interruptOutput = true; });
    });
    await offline();
    await step('离线收到首张页图后模拟渲染失败，不残留半成品', async () => {
      await page.click('#btnRenderNow');
      await page.waitForFunction(() => document.body.textContent.includes('模拟中断'), null, {timeout:10000});
      assert.equal(await page.getAttribute('#pageImg','src'),null);
      assert.ok(await page.isHidden('#spinner'));
      assert.ok(await page.isDisabled('#btnExportMenu'));
      assert.match(await page.textContent('#renderStatusPill'), /模拟中断/);
      assert.ok(await page.isVisible('#btnRetryRender'));
      await review();
    });
    await step('回到编辑确认文稿未丢，返回预览自动重试', async () => {
      await page.click('[data-view=editor]:visible');
      assert.equal(await page.inputValue('#textInput'),'重新写一遍 B');
      await page.click('[data-view=preview]:visible');
      await handReady(page);
      assert.ok(await page.isEnabled('#btnExportMain'));
      assert.doesNotMatch(await page.textContent('#renderStatusPill'),/模拟中断/);
    });
    await online();
    await step('新预览可交付 PDF 且只含一个页面对象', async () => {
      const pdf = (await download(page,'#btnExportMain')).toString('latin1');
      assert.equal(pdf.match(/\/Type\s*\/Page\b/g).length,1);
      assert.match(pdf,/%%EOF\s*$/);
    });
  }},
  24: {tool:'handwrite', name:'长文稿本地保存的尾段与容量不足恢复', async check({page, assert, open, offline, online, step, review}) {
    await handOpen(page, open);
    const draft = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)).text, handKey);
    await step('编辑本地短稿并记住已保存版本', async () => {
      await page.click('[data-view=editor]:visible');
      await page.fill('#textInput','先前已保存');
      assert.equal(await draft(),'先前已保存');
    });
    await offline();
    await step('离线临时拒绝存储写入，保留编辑中内容并提示', async () => {
      await page.evaluate(key => {
        const save = Storage.prototype.setItem;
        Storage.prototype.setItem = function(k,v) {
          if (k === key) throw new DOMException('Quota','QuotaExceededError');
          return save.call(this,k,v);
        };
        window.enableSave = () => { Storage.prototype.setItem = save; };
      }, handKey);
      await page.fill('#textInput','尚未保存的一段');
      assert.equal(await draft(),'先前已保存');
      assert.equal(await page.inputValue('#textInput'),'尚未保存的一段');
      assert.ok(await page.isVisible('#draftWarning'),'草稿写入失败时保留可见提示');
      assert.match(await page.textContent('#draftWarning'),/未保存|保存失败/);
      await review();
    });
    await step('恢复写入后粘贴超过六万字符的配稿，检查末尾与长度', async () => {
      await page.evaluate(() => window.enableSave());
      await page.click('#btnRetrySave');
      assert.equal(await draft(),'尚未保存的一段');
      assert.ok(await page.isHidden('#draftWarning'));
      const long = '前言' + '手写讲义 '.repeat(12020) + '全文结束';
      await page.fill('#textInput',long);
      const content = await draft();
      assert.equal(content.length,long.length);
      assert.ok(content.endsWith('全文结束'));
      assert.ok(await page.isHidden('#draftWarning'));
    });
    await online();
    await step('重开核对末尾，截取摘要输出一页', async () => {
      await page.reload();
      await page.click('[data-view=editor]:visible');
      const restored = await page.inputValue('#textInput');
      assert.ok(restored.endsWith('全文结束'));
      await page.fill('#textInput',restored.slice(-4));
      await page.click('#btnRenderNow');
      await handReady(page);
      assert.ok((await download(page,'#btnExportMain')).includes(Buffer.from('/Count 1')));
    });
  }},
  25: {tool:'handwrite', name:'后台排版线程退出后无需刷新即可重试', async check({page, assert, open, offline, online, step, review}) {
    await page.addInitScript(() => {
      window.startedWorkers = 0;
      window.Worker = class extends Worker {
        constructor(...args) {
          super(...args);
          window.startedWorkers++;
        }
        postMessage(msg, ...args) {
          if (window.failRender && msg.type === 'render') {
            window.failRender = false;
            this.terminate();
            this.dispatchEvent(new ErrorEvent('error', {message:'测试线程中断'}));
          } else super.postMessage(msg,...args);
        }
      };
    });
    await handOpen(page,open);
    const started = await page.evaluate(() => window.startedWorkers);
    await step('在线完成首次排版后再改写正文', async () => {
      assert.ok(started > 0);
      await page.click('[data-view=editor]:visible');
      await page.fill('#textInput','恢复笔迹 25');
      await page.evaluate(() => {window.failRender = true;});
      assert.ok(await page.isDisabled('#btnExportMain'));
    });
    await offline();
    await step('离线发往已终止线程，保留手稿并显示重试入口', async () => {
      await page.click('#btnRenderNow');
      await page.waitForFunction(() => document.body.textContent.includes('测试线程中断'));
      assert.ok(await page.isVisible('#btnRetryRender'));
      assert.match(await page.textContent('#pageLabel'), /0 *\/ *0/);
      assert.ok(await page.isHidden('#spinner'));
      assert.ok(await page.isDisabled('#btnExportMenu'));
      assert.equal(await page.inputValue('#textInput'),'恢复笔迹 25');
      await review();
    });
    await step('离线点击重试，验证确实重建线程且能下载', async () => {
      await page.click('#btnRetryRender');
      await handReady(page);
      assert.equal(await page.evaluate(() => window.startedWorkers),started+1);
      assert.ok(await page.isHidden('#renderError'));
      const png = await handExport(page,'png');
      assert.equal(png.toString('ascii',1,4),'PNG');
    });
    await online();
    await step('重开再次排版且新内容留存', async () => {
      await page.reload();
      await handReady(page);
      assert.equal(await page.inputValue('#textInput'),'恢复笔迹 25');
      assert.ok(await page.isEnabled('#btnExportMain'));
    });
  }},
};
