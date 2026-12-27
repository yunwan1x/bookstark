'use strict';

module.exports = async ({page, run, base, assert}) => {
  const click = selector => page.locator(selector).click();
  const text = selector => page.locator(selector).textContent();
  const tinyFile = {name: 'fixture.txt', mimeType: 'text/plain', buffer: Buffer.from('abc')};

  // Local signaling, data channels and clipboard only. No browser permissions or remote peers.
  await page.addInitScript(() => {
    window.sockets = [];
    window.channels = [];
    window.deliveries = [];
    window.fetch = async url => Response.json(String(url).includes('/availability') ? {available: true} : {});
    window.WebSocket = class extends EventTarget {
      static OPEN = 1;
      constructor(url) {
        super();
        this.url = new URL(url);
        this.readyState = 1;
        sockets.push(this);
        queueMicrotask(() => {
          if (window.failRoom) return this.onerror?.();
          this.dispatchEvent(new Event('open'));
          this.message({type: 'joined'});
        });
      }
      message(msg) { this.onmessage?.({data: JSON.stringify(msg)}); }
      send() {}
      close() { this.readyState = 3; }
    };
    window.testChannel = id => Object.assign(new EventTarget(), {
      id, readyState: 'open', bufferedAmount: 0,
      send(data) {
        if (this.blocked) throw Error('channel blocked');
        if (typeof data === 'string') deliveries.push({peer: this.id, ...JSON.parse(data)});
      },
      close() { this.readyState = 'closed'; }
    });
    window.RTCPeerConnection = class {
      createDataChannel() {
        const channel = testChannel('peer' + channels.length);
        channels.push(channel);
        queueMicrotask(() => channel.onopen());
        return channel;
      }
      async createOffer() { return {}; }
      async setLocalDescription() {}
      close() {}
    };
    Object.defineProperty(navigator, 'clipboard', {value: {writeText: async text => { window.copied = text; }}});
    document.execCommand = () => false;
    if (location.search === '?no-storage') {
      Storage.prototype.setItem = () => { throw new DOMException('Unavailable', 'QuotaExceededError'); };
    }
    window.deferCamera = () => {
      window.requests = 0;
      const stream = document.createElement('canvas').captureStream();
      window.track = stream.getVideoTracks()[0];
      const pending = new Promise(resolve => { window.allowCamera = () => resolve(stream); });
      navigator.mediaDevices.getUserMedia = () => { requests++; return pending; };
    };
  });

  const openDrop = (query = '') => page.goto(base + '/tools/airdrop-share/web/index.html' + query);
  const dropRoom = async (count = 1) => {
    await openDrop();
    await click('#flowCreateBtn');
    await page.evaluate(n => {
      for (let i = 0; i < n; i++) {
        const id = 'peer' + i;
        state.peers.set(id, {id, name: id, channel: testChannel(id)});
      }
      updateAll();
    }, count);
    await click('#flowSelectAllPeersBtn');
  };

  await run(63, 'airdrop · 替换设备名称时可清空并逐字输入带空格的名称', async () => {
    await openDrop();
    await page.fill('#flowDeviceName', '');
    assert.equal(await page.inputValue('#flowDeviceName'), '');
    await page.locator('#flowDeviceName').pressSequentially('Room One');
    await page.press('#flowDeviceName', 'Tab');
    assert.equal(await page.inputValue('#flowDeviceName'), 'Room One');
    await page.reload();
    assert.equal(await page.inputValue('#flowDeviceName'), 'Room One');
  });

  await run(64, 'airdrop · 存储空间不足仍能命名设备、创建及离开房间', async () => {
    await openDrop('?no-storage');
    assert.match(await text('#flowToast'), /无法保存/);
    await page.fill('#flowDeviceName', 'temporary');
    await click('#flowCreateBtn');
    assert.ok(await page.isVisible('#flowRoom'));
    await click('#flowLeaveBtn');
    assert.equal(await page.inputValue('#flowDeviceName'), 'temporary');
  });

  await run(65, 'airdrop · 限制文件大小时标出被跳过的文件并继续发送合规文件', async () => {
    await dropRoom();
    await click('#flowSettingsBtn');
    for (const [input, expected] of [['2048', '1024'], ['0', '1']]) {
      await page.fill('#flowMaxFile', input);
      await page.press('#flowMaxFile', 'Tab');
      assert.equal(await page.inputValue('#flowMaxFile'), expected);
    }
    await click('#flowCloseSettings');
    const bigFile = {...tinyFile, name: 'large.txt', buffer: Buffer.alloc(1024 * 1024 + 1)};
    await page.setInputFiles('#fileInput', [bigFile, tinyFile]);
    await page.waitForFunction(() => deliveries.some(item => item.type === 'file-end'));
    assert.deepEqual(await page.evaluate(() => deliveries.filter(x => x.type === 'file-start').map(x => x.name)), ['fixture.txt']);
    assert.match(await text('#flowToast'), /跳过 1 个.*1 MB/);
    assert.match(await text('#flowTimeline'), /large\.txt.*已跳过/);
    // Skipped files must not evict the received-file history.
    await page.evaluate(async () => {
      addTransfer({id: 'received', direction: 'in', kind: 'file', name: 'received.txt',
        size: 3, status: '完成', url: URL.createObjectURL(new Blob(['abc']))});
      await sendFiles(Array.from({length: 80}, (_, i) => ({name: i + '.txt', size: 2 ** 21})));
    });
    await click('#flowReceivedTab');
    await page.locator('#flowTimeline [data-flow-download="received"]').waitFor();
  });

  await run(66, 'airdrop · 群发部分失败保留草稿，改选后可原样重发缩进和换行', async () => {
    await dropRoom(2);
    const draft = '  x = 1\n  y = 2\n';
    await page.evaluate(() => { state.peers.get('peer1').channel.blocked = true; });
    await page.fill('#flowText', draft);
    await page.press('#flowText', 'Control+Enter');
    assert.equal(await page.inputValue('#flowText'), draft);
    assert.match(await text('#flowToast'), /保留文字/);
    await page.evaluate(() => { state.peers.get('peer1').channel.blocked = false; });
    await click('[data-flow-peer=peer0]');
    await click('#flowSendBtn');
    assert.equal(await page.inputValue('#flowText'), '');
    assert.deepEqual(await page.evaluate(() => deliveries.filter(x => x.type === 'text').map(x => [x.peer, x.text])),
      [['peer0', draft], ['peer1', draft]]);
  });

  await run(67, 'airdrop · 邀请链接复制被拒绝时准确提示，重试成功且临时输入框已移除', async () => {
    await dropRoom();
    await click('#flowShareBtn');
    await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw Error('denied'); }; });
    await click('#flowCopyInviteLink');
    assert.match(await text('#flowToast'), /复制失败/);
    await page.evaluate(() => { document.execCommand = () => { throw Error('unavailable'); }; });
    await click('#flowCopyInviteLink');
    assert.equal(await page.locator('body > textarea').count(), 0);
    await page.evaluate(() => { navigator.clipboard.writeText = async value => { window.copied = value; }; });
    await click('#flowCopyInviteLink');
    assert.equal(await page.evaluate(() => window.copied), await page.inputValue('#flowInviteLink'));
    assert.match(await text('#flowToast'), /已复制/);
  });

  await run(68, 'airdrop · 授权等待期间刷新设备、退出房间，迟到的媒体流立即释放', async () => {
    await dropRoom();
    await click('#flowCameraBtn');
    await page.evaluate(() => deferCamera());
    await click('#flowStartCameraBtn');
    await page.evaluate(() => {
      updateAll();
      document.getElementById('flowStartCameraBtn').click();
    });
    await click('#flowLeaveBtn');
    await page.evaluate(() => allowCamera());
    assert.deepEqual(await page.evaluate(() => [requests, track.readyState, document.getElementById('flowLocalVideo').srcObject]), [1, 'ended', null]);
  });

  const openP2P = async (count = 0) => {
    await page.goto(base + '/tools/p2p-transfer/web/index.html');
    await page.locator('#miniQrWrap svg').waitFor();
    await page.evaluate(n => {
      for (let i = 0; i < n; i++) sockets[0].message({type: 'peer-joined', peer: 'peer' + i});
    }, count);
  };
  const scan = async () => {
    await openP2P();
    await click('#tabJoinBtn');
    await click('#openScanModalBtn');
  };
  const offers = () => page.evaluate(() => deliveries.filter(x => x.type === 'file-offer').map(x => x.peer));

  await run(69, '极速快传 · 取消全部勾选后禁止广播文件，重新勾选只发给目标设备', async () => {
    await openP2P(2);
    await click('[data-toggle-peer=peer0]');
    await click('[data-toggle-peer=peer1]');
    await page.setInputFiles('#fileInput', tinyFile);
    assert.deepEqual(await offers(), []);
    assert.match(await text('#targetPeersHint'), /请勾选/);
    assert.match(await text('#toast'), /请勾选/);
    await click('[data-toggle-peer=peer1]');
    await page.setInputFiles('#fileInput', tinyFile);
    assert.deepEqual(await offers(), ['peer1']);
  });

  await run(70, '极速快传 · 配对串指定的临时服务器不会沿用到数字码和自建房间', async () => {
    await openP2P();
    await click('#tabJoinBtn');
    const uri = 'bookstark-p2p://join?room=123456&sig=https%3A%2F%2Froom.example';
    for (const code of [uri, '333 444', uri]) {
      await page.fill('#joinCodeInput', code);
      await click('#joinSubmitBtn');
      await click('#leaveRoomBtn');
    }
    await click('#tabCreateBtn');
    await page.locator('#miniQrWrap svg').waitFor();
    const host = new URL(base).host;
    assert.deepEqual(await page.evaluate(() => sockets.map(s => s.url.host)), [host, 'room.example', host, 'room.example', host]);
  });

  await run(71, '极速快传 · 关闭扫码窗口释放迟到的相机，播放失败也能重试', async () => {
    await scan();
    await page.evaluate(() => deferCamera());
    await click('#startCameraBtn');
    await page.evaluate(() => document.getElementById('startCameraBtn').click());
    await page.keyboard.press('Escape');
    await page.evaluate(() => allowCamera());
    assert.deepEqual(await page.evaluate(() => [requests, track.readyState, document.getElementById('scanVideo').srcObject]), [1, 'ended', null]);
    await click('#openScanModalBtn');
    await page.evaluate(() => {
      deferCamera();
      document.getElementById('scanVideo').play = async () => { throw Error('blocked'); };
    });
    await click('#startCameraBtn');
    await page.evaluate(() => allowCamera());
    await page.locator('#scanStatus').waitFor();
    assert.equal(await page.evaluate(() => track.readyState), 'ended');
    assert.ok(await page.isEnabled('#startCameraBtn'));
  });

  await run(72, '极速快传 · 损坏截图可见报错，关闭窗口取消识别，再选有效截图可加入', async () => {
    await scan();
    const image = {name: 'code.png', mimeType: 'image/png', buffer: Buffer.from('broken')};
    await page.setInputFiles('#qrImgFileInput', image);
    await page.locator('#scanStatus').waitFor();
    assert.match(await text('#scanStatus'), /未在图片中识别/);
    image.buffer = Buffer.from(await page.evaluate(() => {
      const qr = qrcode(0, 'M');
      qr.addData('bookstark-p2p://join?room=234567');
      qr.make();
      return qr.createDataURL(6, 24).split(',')[1];
    }), 'base64');
    image.mimeType = 'image/gif';
    image.name = 'code.gif';
    await page.evaluate(() => {
      const decode = Image.prototype.decode;
      Image.prototype.decode = async function() {
        await decode.call(this);
        await new Promise(resolve => { window.resumeImage = resolve; });
      };
      window.restoreDecode = () => { Image.prototype.decode = decode; };
    });
    await page.setInputFiles('#qrImgFileInput', image);
    await page.waitForFunction(() => window.resumeImage);
    await page.keyboard.press('Escape');
    await page.evaluate(() => { resumeImage(); restoreDecode(); });
    assert.equal(await page.evaluate(() => sockets.length), 1);
    await click('#openScanModalBtn');
    await page.setInputFiles('#qrImgFileInput', image);
    await page.locator('#joinedBanner').waitFor();
    assert.equal(await text('#joinedRoomCodeText'), '234 567');
  });

  await run(73, '极速快传 · 换码失败清空无效二维码和复制入口，重试恢复', async () => {
    await openP2P();
    await page.evaluate(() => { window.failRoom = true; });
    await click('#refreshRoomBtn');
    assert.equal(await text('#roomCodeValue'), '--- ---');
    assert.equal(await page.locator('#miniQrWrap svg, #qrModalSvgWrap svg').count(), 0);
    assert.match(await text('#toast'), /无法连接/);
    for (const selector of ['#copyCodeBtn', '#copyUriBtn', '#openQrModalBtn']) assert.ok(await page.isDisabled(selector));
    await page.evaluate(() => { window.failRoom = false; });
    await click('#refreshRoomBtn');
    await page.locator('#miniQrWrap svg').waitFor();
    await click('#copyCodeBtn');
    assert.equal(await page.evaluate(() => copied), (await text('#roomCodeValue')).replace(' ', ''));
  });

  await run(74, '极速快传 · 发送缓冲区满时取消并清理，迟到的缓冲事件不会恢复旧记录', async () => {
    await openP2P(1);
    await page.setInputFiles('#fileInput', tinyFile);
    await page.evaluate(() => {
      const dc = channels[0];
      dc.bufferedAmount = 4 * 1024 * 1024;
      const add = dc.addEventListener.bind(dc);
      dc.addEventListener = (type, fn) => { add(type, fn); if (type === 'bufferedamountlow') window.waiting = true; };
      const {id} = deliveries.find(item => item.type === 'file-offer');
      dc.onmessage({data: JSON.stringify({type: 'file-accept', id})});
    });
    await page.waitForFunction(() => window.waiting);
    await page.evaluate(() => {
      document.querySelector('[data-cancel-tr]').click();
      document.querySelector('#clearDoneBtn').click();
      channels[0].dispatchEvent(new Event('bufferedamountlow'));
    });
    assert.equal(await page.locator('[data-transfer-id]').count(), 0);
    assert.equal(await page.evaluate(() => deliveries.filter(x => x.type === 'file-cancel').length), 1);
    await page.setInputFiles('#fileInput', tinyFile);
    assert.equal(await page.locator('[data-status=pending]').count(), 1);
    await page.evaluate(() => { channels[0].blocked = true; });
    await click('[data-cancel-tr]');
    assert.equal(await page.locator('[data-status=cancelled]').count(), 1);

    // Once all bytes have arrived, losing the peer is not a local cancellation.
    await openP2P(1);
    await page.evaluate(async () => {
      const dc = channels[0], id = 'incoming';
      const control = message => dc.onmessage({data: JSON.stringify({id, ...message})});
      const bytes = new TextEncoder().encode('abc');
      const sha256 = await P2PProtocol.sha256Hex(new Blob([bytes]));
      await control({type: 'file-offer', name: 'received.txt', size: bytes.length, totalChunks: 1});
      await dc.onmessage({data: P2PProtocol.encodeChunkFrame(id, 0, bytes)});
      const verifying = control({type: 'file-complete', sha256});
      dc.close();
      dc.onclose();
      await verifying;
    });
    assert.equal(await page.locator('[data-transfer-id="incoming"]').getAttribute('data-status'), 'done');
  });
};
