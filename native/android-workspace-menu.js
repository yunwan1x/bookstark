(function (token, local, switchWorkspace) {
  'use strict';
  const bridge = window.BookStarkNative;
  const itemID = 'bookstark-workspace-switch';
  if (!switchWorkspace && !bridge?.postMessage) return;
  const choose = () => {
    window.BookStarkHeaderMenus?.closeAll();
    if (switchWorkspace) switchWorkspace();
    else bridge.postMessage(JSON.stringify({id: 'workspace-menu', action: 'workspace-menu', args: {token}}));
  };
  const mounted = document.getElementById(itemID);
  if (mounted) {
    mounted.onclick = choose;
    return;
  }

  const panel = document.querySelector('#user-menu-dropdown > div');
  const guestLogin = document.querySelector('header .header-login-link');
  const loginCard = location.pathname === '/login' ? document.querySelector('main #account')?.parentElement.parentElement : null;
  if (!panel && !guestLogin && !loginCard) return;

  const zh = document.documentElement.lang.startsWith('zh');
  const workspaceLabel = zh ? '工作区' : 'Workspace';
  const switchLabel = zh ? '切换工作区' : 'Switch workspace';
  const current = local ? (zh ? '本地工作区' : 'Local workspace') : location.host;
  const button = document.createElement('button');
  button.id = itemID;
  button.type = 'button';
  button.title = switchLabel;
  button.onclick = choose;

  const style = document.createElement('style');
  style.textContent = `
    #user-menu-dropdown .android-workspace-panel { width: min(17rem, calc(100vw - 1.5rem)); }
    .android-workspace-account { padding: .4rem .75rem; color: var(--color-text-secondary); font-size: .8rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    #user-menu-dropdown .android-workspace-section { margin-bottom: .25rem; padding: .125rem .25rem .375rem; border-bottom: 1px solid var(--color-border); }
    #user-menu-dropdown #${itemID} { width: 100%; min-height: 44px; display: flex; align-items: center; gap: .5rem; padding: .375rem .5rem; border-radius: var(--radius-md); color: var(--color-text); background: var(--color-bg-hover); text-align: start; }
    #user-menu-dropdown #${itemID} .menu-icon { flex: none; margin: 0; }
    #${itemID} .android-workspace-label { flex: none; font-weight: 600; }
    #${itemID} .android-workspace-current { flex: 1; min-width: 0; color: var(--color-text-secondary); text-align: end; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: .75rem; }
    #${itemID}:focus-visible { outline: 2px solid var(--color-focus); outline-offset: -2px; }
    #${itemID}.android-workspace-guest { min-height: 44px; padding: .375rem; color: var(--color-primary, #2563eb); font-size: .875rem; white-space: nowrap; }
    #${itemID}.android-workspace-login { display: block; margin: .5rem auto 0; }
  `;
  document.head.append(style);

  if (!panel) {
    button.className = 'android-workspace-guest';
    button.textContent = guestLogin ? workspaceLabel : switchLabel;
    if (guestLogin) guestLogin.after(button);
    else {
      button.classList.add('android-workspace-login');
      loginCard.append(button);
    }
    return;
  }

  panel.classList.add('android-workspace-panel');
  const trigger = document.getElementById('user-menu-trigger');
  if (trigger && !trigger.hasAttribute('data-click-menu')) {
    // Older pages bind desktop hover to the avatar. A touch can send a
    // synthetic mouse enter before the click, which would toggle it twice.
    const wrapper = trigger.parentElement;
    const ignoreHover = event => {
      if (event.target === wrapper) event.stopImmediatePropagation();
    };
    wrapper.addEventListener('mouseenter', ignoreHover, true);
    wrapper.addEventListener('mouseleave', ignoreHover, true);
  }
  const account = trigger?.querySelector('span')?.textContent.trim();
  if (account) {
    const accountLabel = document.createElement('div');
    accountLabel.className = 'android-workspace-account';
    accountLabel.textContent = account;
    panel.prepend(accountLabel);
  }
  button.className = 'header-menu-item';
  button.setAttribute('role', 'menuitem');
  const icon = document.createElement('i');
  icon.className = 'fa-solid fa-layer-group menu-icon';
  icon.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.className = 'android-workspace-label';
  label.textContent = workspaceLabel;
  const value = document.createElement('span');
  value.className = 'android-workspace-current';
  value.textContent = current;
  const arrow = document.createElement('i');
  arrow.className = 'fa-solid fa-chevron-right menu-icon';
  arrow.setAttribute('aria-hidden', 'true');
  button.append(icon, label, value, arrow);
  const section = document.createElement('div');
  section.className = 'android-workspace-section';
  section.setAttribute('role', 'presentation');
  section.append(button);
  if (account) panel.firstElementChild.after(section);
  else panel.prepend(section);
})
