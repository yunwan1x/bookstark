// The library shares the session manager's profiles. Credentials never enter this view.
window.createDeviceLibrary = function (app, { loadJson, saveJson, saveProfiles }) {
  const $ = id => document.getElementById(id);
  const menu = $("deviceMenu");
  const artwork = new Map([...$("deviceArt").children].map(img => [img.dataset.type, img]));
  const types = {
    rdp: ["RDP", "fa-brands fa-windows"],
    vnc: ["VNC", "fa fa-desktop"],
    android: ["Android", "fa-brands fa-android"]
  };
  const key = "bookstark.remoteDesktop.layout";
  let layout = loadJson(key, "list") === "grid" ? "grid" : "list";
  let sort = "lastUsed", direction = -1;

  function node(tag, cls, text) {
    const el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  function action(label, icon, fn) {
    const el = node("button", "", label);
    if (icon) el.prepend(node("i", "fa fa-" + icon));
    el.onclick = fn;
    return el;
  }

  function showMenu(anchor, p) {
    if (!menu.hidden && menu.anchor === anchor) {
      menu.hidden = true;
      return;
    }
    menu.anchor = anchor;
    menu.replaceChildren(
      action(p.favorite ? "取消收藏" : "收藏", "star", () => {
        p.favorite = !p.favorite;
        saveProfiles();
        render();
      }),
      action("编辑", "pen", () => app.openConnModal(p)),
      action("复制配置", "copy", () => app.openConnModal(p, p.protocol, true)),
      action("删除", "trash", () => {
        $("deleteName").textContent = p.name;
        $("deleteDevice").showModal();
        $("confirmDelete").onclick = () => {
          $("deleteDevice").close();
          app.deleteProfile(p.id);
        };
      })
    );
    menu.hidden = false;
    const r = anchor.getBoundingClientRect();
    menu.style.left = Math.max(8, r.right - menu.offsetWidth) + "px";
    menu.style.top = Math.max(8, r.bottom + menu.offsetHeight + 10 > innerHeight
      ? r.top - menu.offsetHeight : r.bottom + 4) + "px";
  }

  function formatTime(timestamp) {
    const date = new Date(timestamp);
    const time = date.toLocaleTimeString("zh-CN", {hour:"2-digit", minute:"2-digit", hour12:false});
    const day = new Date();
    if (date.toDateString() === day.toDateString()) return "今天 " + time;
    day.setDate(day.getDate() - 1);
    if (date.toDateString() === day.toDateString()) return "昨天 " + time;
    return (date.getMonth()+1) + "月" + date.getDate() + "日 " + time;
  }

  function device(p, card) {
    const session = [...app.sessions.values()].find(s => s.profile.id === p.id);
    const connected = session?.status === "connected";
    const [label, icon] = types[p.protocol] || types.rdp;
    const item = node("article", (card ? "device-card " : "device-row ") + p.protocol);
    const open = action("", "", () => {
      if (session) app.selectSession(session.id);
      else {
        open.disabled = true;
        app.connectProfile(p).finally(() => { open.disabled = false; });
      }
    });
    open.className = "device-open";
    const title = node("span", "device-name");
    if (!card) title.append(node("i", icon));
    if (connected) title.append(node("span", "status-dot ok"));
    if (p.favorite) title.append(node("i", "fa fa-star"));
    title.append(node("strong", "", p.name));
    const addr = p.host + (p.port === ({rdp:3389,vnc:5900,android:5555})[p.protocol] ? "" : ":" + p.port);
    open.title = p.name + " · " + p.host + ":" + p.port;
    open.append(title, node("span", "address", addr), node("span", "protocol", label));
    if (card) {
      const image = (artwork.get(p.protocol) || artwork.get("rdp")).cloneNode();
      image.className = "device-art";
      open.append(image);
    } else {
      const used = p.lastUsed ? formatTime(p.lastUsed) : "—";
      open.append(node("span", "last-used", used), node("span", "connect-link", session ? "切换" : "连接"));
    }
    const more = action("", "ellipsis-h", () => showMenu(more, p));
    more.className = "device-more";
    more.setAttribute("aria-label", "管理 " + p.name);
    item.append(open, more);
    return item;
  }

  function render() {
    menu.hidden = true;
    const list = $("hostList");
    const recent = app.profiles.filter(p => p.lastUsed).sort((a,b) => b.lastUsed - a.lastUsed).slice(0,3);
    $("recent").hidden = !recent.length || !!app.searchQuery || app.filterProto !== "all";
    $("recentList").replaceChildren(...recent.map(p => device(p, true)));
    $("deviceFilters").hidden = !app.profiles.length;
    $("searchInput").parentElement.hidden = !app.profiles.length;
    $("btnNewConn").hidden = !app.profiles.length;
    const visible = app.profiles.filter(p => (app.filterProto === "all" || p.protocol === app.filterProto)
      && [p.name,p.host,p.port,p.protocol,p.username,p.proxyType,p.proxyHost,p.sshHost]
        .join(" ").toLowerCase().includes(app.searchQuery));
    visible.sort((a,b) => Number(!!b.favorite) - Number(!!a.favorite) || direction *
      (sort === "name" ? a.name.localeCompare(b.name,"zh-CN") : (a.lastUsed || 0) - (b.lastUsed || 0)));
    list.replaceChildren();
    list.className = layout === "grid" ? "device-grid" : "device-list";
    document.querySelectorAll("[data-layout]").forEach(el => el.classList.toggle("active", el.dataset.layout === layout));
    if (!visible.length) {
      const empty = node("div", "device-empty");
      if (!app.profiles.length) {
        empty.append(node("i", "fa fa-desktop"), action("添加第一台设备", "plus", () => app.openConnModal(null)));
      } else empty.textContent = "没有匹配的设备";
      list.append(empty);
      return;
    }
    if (layout === "list") {
      const head = node("div","device-columns");
      const heading = (name, field) => action(name + (sort === field ? direction === 1 ? " ↑" : " ↓" : ""), "", () => {
        direction = sort === field ? -direction : field === "name" ? 1 : -1;
        sort = field;
        render();
      });
      head.append(heading("名称","name"), node("span","address","地址"), node("span","","协议"), heading("最近使用","lastUsed"));
      list.append(head);
    }
    list.append(...visible.map(p => device(p, layout === "grid")));
  }

  $("searchInput").oninput = event => {
    app.searchQuery = event.target.value.trim().toLowerCase();
    render();
  };
  document.querySelectorAll("[data-filter]").forEach(btn => btn.onclick = () => {
    document.querySelector(".filter-pills .active").classList.remove("active");
    btn.classList.add("active");
    app.filterProto = btn.dataset.filter;
    render();
  });
  document.querySelectorAll("[data-layout]").forEach(btn => btn.onclick = () => {
    layout = btn.dataset.layout;
    saveJson(key, layout);
    render();
  });
  document.addEventListener("click", e => { if (!e.target.closest(".device-more")) menu.hidden = true; });
  window.addEventListener("resize", () => menu.hidden = true);
  $("welcomeView").addEventListener("scroll", () => menu.hidden = true, true);
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      menu.hidden = true;
      if (!$("connModal").hidden) $("btnCancelConn").click();
    }
  });
  return render;
};
