// Position one transient panel relative to the toolbar, including in fullscreen.
window.initSessionDock = function (app) {
  const $ = id => document.getElementById(id);
  const stage = $("stage"), bar = $("floatingToolbar"), grip = $("grip");
  const panels = [...stage.querySelectorAll(".popover, #fileDrawer")];
  const clamp = (x, max) => Math.max(6, Math.min(x, max - 6));
  let edge = "bottom", fraction = 0.5, timer, drag;

  function position() {
    if (bar.hidden) return;
    const width = stage.clientWidth;
    const height = Math.min(stage.clientHeight, $("viewportHost").offsetHeight || stage.clientHeight);
    const x = clamp(width * fraction - bar.offsetWidth / 2, width - bar.offsetWidth);
    const inset = height > 450 && !app.touchpadEnabled && !app.vkbdVisible ? 54 : 8;
    const y = edge === "top" || app.vkbdFloating ? 8 : Math.max(6, height - bar.offsetHeight - inset);
    bar.style.left = x + "px";
    bar.style.top = y + "px";
    const panel = panels.find(el => !el.hidden);
    if (!panel) return;
    const above = y > stage.clientHeight / 2;
    const room = above ? y : stage.clientHeight - y - bar.offsetHeight;
    panel.style.maxHeight = Math.max(64, room - 20) + "px";
    panel.style.left = clamp(x + bar.offsetWidth / 2 - panel.offsetWidth / 2, width - panel.offsetWidth) + "px";
    panel.style.top = (above ? y - panel.offsetHeight - 10 : y + bar.offsetHeight + 10) + "px";
  }

  function wake() {
    clearTimeout(timer);
    bar.classList.remove("resting");
    position();
    timer = setTimeout(() => {
      if (!drag && !panels.some(p => !p.hidden) && !app.touchpadEnabled && !app.vkbdVisible &&
          !bar.matches(":hover, :has(:focus-visible)")) bar.classList.add("resting");
    }, 3000);
  }
  const observer = new ResizeObserver(position);
  for (const el of [bar, stage, $("viewportHost"), ...panels]) observer.observe(el);
  const changes = new MutationObserver(wake);
  for (const el of [bar, ...panels]) changes.observe(el, {attributeFilter:["hidden"]});
  bar.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") wake(); });
  bar.addEventListener("pointerleave", wake);
  bar.addEventListener("focusin", wake);
  bar.addEventListener("focusout", wake);
  grip.onclick = wake;
  grip.onpointerdown = e => {
    drag = e.pointerId;
    grip.setPointerCapture(drag);
    wake();
  };
  grip.onpointermove = e => {
    if (drag !== e.pointerId) return;
    const rect = stage.getBoundingClientRect();
    fraction = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    edge = e.clientY - rect.top < rect.height / 2 ? "top" : "bottom";
    position();
  };
  grip.onlostpointercapture = () => { drag = undefined; wake(); };
  for (const btn of bar.querySelectorAll("button[title]")) {
    if (!btn.hasAttribute("aria-label")) btn.setAttribute("aria-label", btn.title);
  }
  $("moreTools").onclick = () => app.togglePopover("moreMenu");
  $("moreMenu").addEventListener("click", () => $("moreMenu").hidden = true);
  document.querySelector(".close-panel").onclick = () => app.closeAllPopovers();
  document.addEventListener("pointerdown", e => {
    if (!e.target.closest(".popover, #floatingToolbar, #fileDrawer")) app.closeAllPopovers();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") app.closeAllPopovers();
  });
  for (const btn of $("fileTabs").children) btn.onclick = () => {
    $("fdPaneClip").classList.toggle("receiving", btn.dataset.files === "receive");
  };
  return wake;
};
