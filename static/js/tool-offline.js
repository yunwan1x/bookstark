// The worker caches only an anonymous layout. Resolve its owner before the
// market store captures a workspace or the runner opens a sandbox.
(function () {
  'use strict';
  const local = window.BookStarkLocal, body = document.body;
  const run = /^\/tools\/run\/(-?[1-9]\d*)$/.exec(location.pathname);
  const list = location.pathname === '/market' || (location.pathname === '/shares' &&
    ['type','tab'].some(key => new URLSearchParams(location.search).get(key) === 'tool'));
  let owner;
  function lock() {
    body.dataset.localState = 'locked';
    delete body.dataset.marketWorkspace;
    document.title = 'BookStark';
    body.replaceChildren(document.getElementById('bs-shell-gate'));
  }
  async function verify() {
    const state = await local.read(true);
    const active = await local.active();
    if (body.dataset.localState === 'locked' || !owner?.epoch || !state ||
        state.auth || state.member_id !== owner.member_id ||
        active?.member_id !== owner.member_id || active.epoch !== owner.epoch) throw Error('locked');
  }
  async function showList() {
    const rows = await BookStarkMarketStore.cachedTools();
    await verify();
    document.getElementById('toolPullbar').remove();
    const main = document.getElementById('toolRuntime');
    main.className = 'tool-offline-list';
    main.innerHTML = '<header><a href="/home">返回首页</a><button type="button">重新加载</button></header>' +
      '<h1>本机已缓存的工具</h1><div class="tool-offline-grid"></div>';
    main.querySelector('button').onclick = () => location.reload();
    const grid = main.querySelector('.tool-offline-grid');
    if (!rows.length) grid.textContent = '本机还没有缓存。联网后打开一次工具，即可在这里找到它。';
    for (const row of rows) {
      const link = document.createElement('a');
      link.href = '/tools/run/' + row.id;
      link.dataset.toolId = row.id;
      link.className = 'market-card';
      link.innerHTML = BookStarkToolAppearance.html(row) + '<strong></strong><i class="fa-solid fa-chevron-right" aria-hidden="true"></i>';
      link.querySelector('strong').textContent = row.title;
      grid.appendChild(link);
    }
    body.dataset.localState = 'ready';
    if (rows.length) BSDialog.offlineToast('正在使用本机内容');
    window.addEventListener('online', () => BSDialog.offlineToast('网络已恢复，可重新加载', 'success', 'online'));
  }
  async function start() {
    if (!list && (!run || !Number.isSafeInteger(Number(run[1])))) return lock();
    if (!await local.ready) return lock();
    owner = await local.active();
    await verify();
    const recheck = () => verify().catch(lock);
    window.addEventListener('bs:local-change', ({detail}) => {
      if (['locked','auth'].includes(detail.state)) lock();
      else if (detail.state === 'account') recheck();
    });
    window.addEventListener('pageshow', recheck);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) recheck(); });
    body.dataset.marketWorkspace = 'member-' + owner.member_id;
    if (run) document.getElementById('toolRuntime').dataset.toolId = run[1];
    for (const source of document.getElementById('toolOfflineScripts').content.querySelectorAll('script[src]')) {
      await new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.onload = resolve;
        script.onerror = reject;
        script.src = source.src;
        document.head.appendChild(script);
      });
      if (list) return showList(); // Only the store is needed to list snapshots.
      if (body.dataset.localState === 'locked') return;
    }
    await verify();
    body.dataset.localState = 'ready';
  }
  start().catch(lock);
})();
