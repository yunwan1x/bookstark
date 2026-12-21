const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PKG_DIR = path.resolve(
  __dirname,
  process.env.SSH_PACKAGE_DIR || "../../../../artifacts/ssh-terminal/package",
);
const SHOT_DIR = process.env.SSH_SHOT_DIR || path.resolve(
  __dirname,
  "../../../../artifacts/ssh-ui-redesign/e2e",
);

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".woff2": "font/woff2",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
};

function hexToRgbCss(hex) {
  const clean = hex.replace("#", "");
  const n = parseInt(clean, 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      const filePath = path.join(rootDir, rel);
      if (!filePath.startsWith(rootDir) || !fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

(async () => {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const { server, url } = await startStaticServer(PKG_DIR);
  const browser = await chromium.launch({ args: ["--no-sandbox"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);

  const errors = [];
  page.on("pageerror", (err) => errors.push("pageerror: " + err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push("console: " + msg.text());
  });

  // Mock BookStark bridge + lightweight mock Worker so we can exercise live Terminal, SFTP, Docker, and full theme switching cleanly
  await page.addInitScript(() => {
    localStorage.setItem("ssh.language", "zh");
    localStorage.setItem(
      "ssh.hosts",
      JSON.stringify([
        {
          id: "host-prod-hk",
          protocol: "ssh",
          name: "演示测试机",
          host: "test.example.invalid",
          port: 22,
          user: "root",
          auth: "password",
          shell: "bash",
          remember: false,
        },
        {
          id: "host-nas-lan",
          protocol: "ssh",
          name: "内网 NAS 节点",
          host: "192.168.1.20",
          port: 2222,
          user: "admin",
          auth: "password",
          shell: "zsh",
          remember: false,
        },
        {
          id: "legacy-dav-1",
          protocol: "webdav",
          name: "旧 WebDAV 网盘",
          host: "nas.local",
          url: "https://nas.local:5244/dav",
          user: "admin",
          auth: "password",
        },
      ]),
    );

    const secretStore = new Map();
    window.BookStark = {
      secrets: {
        get: async (k) => secretStore.get(k) || "",
        set: async (k, v) => secretStore.set(k, v),
        remove: async (k) => secretStore.delete(k),
      },
      sockets: {
        connect: async () => ({
          send: async () => {},
          close: () => {},
          closed: new Promise(() => {}),
          readable: {
            getReader: () => ({
              read: () => new Promise(() => {}),
              releaseLock: () => {},
            }),
          },
        }),
      },
    };

    window.__requests = [];
    const NativeWorker = window.Worker;
    window.Worker = class MockSSHWorker {
      constructor() {
        this.onmessage = null;
        this.onerror = null;
        setTimeout(() => this.onmessage?.({ data: { type: "ready" } }), 20);
      }
      postMessage(msg) {
        if (msg.type === "connect") {
          setTimeout(() => {
            this.onmessage?.({ data: { type: "connected", id: msg.id } });
            const banner =
              "\x1b[1;32mroot@prod-hk-01\x1b[0m:\x1b[1;34m/srv/bookstark\x1b[0m# docker ps --format 'table {{.Names}}\\t{{.Status}}\\t{{.Ports}}'\r\n" +
              "NAMES               STATUS              PORTS\r\n" +
              "\x1b[36mbookstark-web\x1b[0m       Up 14 days          0.0.0.0:8089->8080/tcp\r\n" +
              "\x1b[36mcaddy-edge\x1b[0m          Up 14 days          0.0.0.0:443->443/tcp\r\n" +
              "\x1b[36mredis-cache\x1b[0m         Up 28 days          6379/tcp\r\n" +
              "\x1b[1;32mroot@prod-hk-01\x1b[0m:\x1b[1;34m/srv/bookstark\x1b[0m# systemctl status bookstark --no-pager -n 3\r\n" +
              "● bookstark.service - BookStark Knowledge & Tools Server\r\n" +
              "     Active: \x1b[1;32mactive (running)\x1b[0m since Mon 2026-11-25 04:12:08 CST\r\n" +
              "\x1b[1;32mroot@prod-hk-01\x1b[0m:\x1b[1;34m/srv/bookstark\x1b[0m# ";
            this.onmessage?.({
              data: { type: "output", id: msg.id, data: new TextEncoder().encode(banner) },
            });
          }, 40);
        } else if (msg.type === "fs-req" && msg.op === "write") {
          setTimeout(() => this.onmessage?.({ data: { type: "fs-res", reqId: msg.reqId, ok: true } }), 20);
        } else if (msg.type === "fs-req" && msg.op === "list") {
          const entries = [
            { name: "data", path: "/srv/bookstark/data", isDir: true, size: 4096, mode: "0755", modTime: 1796780000 },
            { name: "logs", path: "/srv/bookstark/logs", isDir: true, size: 4096, mode: "0755", modTime: 1796780000 },
            { name: "configs", path: "/srv/bookstark/configs", isDir: true, size: 4096, mode: "0755", modTime: 1796780000 },
            { name: "docker-compose.yml", path: "/srv/bookstark/docker-compose.yml", isDir: false, size: 2480, mode: "0644", modTime: 1796792000 },
            { name: ".env", path: "/srv/bookstark/.env", isDir: false, size: 512, mode: "0600", modTime: 1796790000 },
            { name: "deploy.sh", path: "/srv/bookstark/deploy.sh", isDir: false, size: 1842, mode: "0755", modTime: 1796775000 },
            { name: "backup-2026.tar.gz", path: "/srv/bookstark/backup-2026.tar.gz", isDir: false, size: 18432000, mode: "0644", modTime: 1796710000 },
            { name: "access.log", path: "/srv/bookstark/access.log", isDir: false, size: 92410, mode: "0644", modTime: 1796795000 },
          ];
          setTimeout(() => {
            this.onmessage?.({
              data: { type: "fs-res", reqId: msg.reqId, ok: true, cwd: msg.path || "/srv/bookstark", entries: JSON.stringify(entries) },
            });
          }, 25);
        } else if (msg.type === "exec-req") {
          const cmd = msg.command;
          window.__requests.push(cmd);
          let stdout = "";
          const lines = rows => rows.map(row => JSON.stringify(row)).join("\n");
          if (cmd.startsWith("docker version")) stdout = "27.4.1\n---SEP---\n2.31.0";
          if (cmd.startsWith("docker ps")) stdout = lines([
            { ID: "001", Names: "bookstark-web", Image: "bookstark:latest", State: "running", Status: "Up 14 days", Ports: "0.0.0.0:8089->8080/tcp", Labels: "com.docker.compose.project=bookstark" },
            { ID: "002", Names: "caddy-edge", Image: "caddy:2.8", State: "running", Status: "Up 14 days", Ports: "443/tcp", Labels: "com.docker.compose.project=bookstark" },
            { ID: "003", Names: "redis-cache", Image: "redis:7", State: "running", Status: "Up 28 days", Ports: "6379/tcp", Labels: "com.docker.compose.project=infra" },
            { ID: "004", Names: "worker-cron", Image: "alpine:3.20", State: "exited", Status: "Exited (0) 2 hours ago" },
          ]);
          if (cmd.startsWith("docker stats")) stdout = lines([
            { Name: "bookstark-web", CPUPerc: "12.4%", MemUsage: "256MiB / 1GiB" },
            { Name: "caddy-edge", CPUPerc: "0.32%", MemUsage: "42MiB / 8GiB" },
            { Name: "redis-cache", CPUPerc: "0.18%", MemUsage: "24MiB / 8GiB" },
          ]);
          if (cmd.startsWith("docker system df")) stdout = lines([{ Type: "Images", Size: "1.82GB", Reclaimable: "312MB" }]);
          if (cmd.startsWith("docker compose ls")) stdout = JSON.stringify([{ Name: "bookstark", Status: "running(2)" }, { Name: "infra", Status: "running(1)" }]);
          if (cmd.startsWith("docker inspect")) stdout = JSON.stringify([{ Id: cmd.slice(-5), Config: {} }]);
          setTimeout(() => {
            this.onmessage?.({
              data: { type: "exec-res", reqId: msg.reqId, ok: true, code: 0, stdout, stderr: "" },
            });
          }, 30);
        } else if (msg.type === "exec-stream-start") {
          window.__requests.push(msg.command);
          const chunk = "10:24:01   Server ready " + msg.command.slice(-5) + "\n" +
            "10:24:02   GET /                 200\n10:24:05   GET /api              200\n" +
            "10:24:09   GET /home             200\n10:24:16   GET /                 200\n";
          setTimeout(() => this.onmessage?.({ data: { type: "exec-stream", streamId: msg.streamId, chunk } }), 50);
        }
      }
      terminate() {}
    };
    window.__NativeWorker = NativeWorker;
  });

  try {
    await page.goto(url, { waitUntil: "networkidle" });
    await page.locator("#host").waitFor();

    // 1. Assert WebDAV is 100% removed & legacy WebDAV host filtered cleanly
    for (const sel of ["#protoFilter", "#protoSwitch", "#davFields", "#testDav", "#protocol"]) {
      assert.equal(await page.locator(sel).count(), 0, `${sel} must be removed`);
    }
    assert.equal(await page.locator("#hostList .host-item").count(), 2, "Only 2 SSH hosts should appear; legacy WebDAV filtered");
    assert.ok(!(await page.locator("#hostList").textContent()).includes("WebDAV"));
    console.log("CHECK 1 PASS: WebDAV removed & legacy entry safely filtered");

    await page.click("#roomSwitch");
    await page.locator(".rack-monitor").waitFor();
    assert.match(await page.textContent("#rackStatus"), /2 .*0 /);
    await page.screenshot({ path: path.join(SHOT_DIR, "room-01-rack.png") });
    await page.click(".host-item .host-row");
    assert.equal(await page.locator("#host").inputValue(), "test.example.invalid");
    assert.equal(await page.locator(".tab").count(), 0, "Selection doesn't connect");
    await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.animationName === "desk-in").map(a => a.finished)));
    await page.screenshot({ path: path.join(SHOT_DIR, "room-02-form.png") });
    assert.equal(await page.textContent("#formTitle"), "编辑主机");
    assert.equal(await page.locator(".panel-bolts i").first().isVisible(), true);
    for (const width of [390, 320, 700, 1024]) {
      await page.setViewportSize({ width, height: 844 });
      for (const mode of ["key", "none", "password"]) {
        await page.locator(`#authSegments [value="${mode}"] + span`).click();
        assert.equal(await page.locator(`#${mode}Fields`).isVisible(), true);
        assert.ok(await page.locator("#connectionForm").evaluate(el => el.scrollWidth <= el.clientWidth + 1),
          `Editor overflow at ${width}px in ${mode} mode`);
      }
      if (width === 390) await page.screenshot({ path: path.join(SHOT_DIR, "phone-editor.png") });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.click("#language");
    assert.equal(await page.textContent("#formTitle"), "Edit host");
    await page.click("#language");
    await page.click("#rackBack");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(SHOT_DIR, "room-03-phone.png") });
    await page.click("#rackPick");
    await page.locator("#sidebar .host-row").first().waitFor();
    await page.keyboard.press("Escape");
    await page.click("#rackResume");
    await page.click("#roomSwitch");
    assert.equal(await page.locator("#host").inputValue(), "test.example.invalid");
    await page.setViewportSize({ width: 1440, height: 900 });

    assert.equal(await page.textContent("#formTitle"), "编辑连接");
    assert.equal(await page.locator(".panel-bolts i").first().isVisible(), false);
    // 2. Test selecting host -> form Edit mode + Delete button, with no sidebar actions
    await page.locator('#hostList .host-item[data-host-id="host-prod-hk"] .host-row').click();
    assert.equal(await page.locator("#deleteHost").isVisible(), true, "#deleteHost must be visible when editing a saved host");
    await page.screenshot({ path: path.join(SHOT_DIR, "e2e_05_clean_ssh_form.png") });

    // The standalone package loads components.css without the host's variables.css.
    async function checkDialogButtons(name) {
      const dialog = page.locator("#bs-dialog-overlay.active #bs-dialog-box");
      await dialog.waitFor();
      const buttons = await dialog.locator(".bs-btn").evaluateAll(nodes => nodes.map(b => {
        const style = getComputedStyle(b);
        return [style.paddingLeft, style.paddingRight, b.offsetHeight, b.scrollWidth <= b.clientWidth];
      }));
      const height = page.viewportSize().width <= 768 ? 40 : 36;
      assert.deepEqual(buttons, Array(2).fill(["16px", "16px", height, true]), name);
      assert.ok(await dialog.evaluate(b => b.scrollWidth <= b.clientWidth), name);
      await dialog.screenshot({ path: path.join(SHOT_DIR, name + ".png"), animations: "disabled" });
    }

    // Each row opens the editor without overlaying controls on the host address.
    const nas = page.locator('#hostList .host-item[data-host-id="host-nas-lan"]');
    await nas.hover();
    assert.equal(await nas.locator("button").count(), 1);
    await nas.locator(".host-row").click();
    assert.equal(await page.locator("#hostID").inputValue(), "host-nas-lan");
    assert.equal(await nas.locator("button").count(), 1);
    await page.locator("#deleteHost").click();
    await checkDialogButtons("delete-host");
    await page.locator("#bs-dialog-overlay button").last().click();
    await page.waitForTimeout(120);
    assert.equal(await page.locator("#hostList .host-item").count(), 1, "Editor deletion removes host cleanly");
    const savedAfterDel = await page.evaluate(() => JSON.parse(localStorage.getItem("ssh.hosts") || "[]"));
    assert.equal(savedAfterDel.length, 1);
    assert.equal(savedAfterDel[0].id, "host-prod-hk");

    // Add a second host back so sidebar looks rich in screenshots, then connect to host-prod-hk
    await page.locator("#addHost").click();
    await page.locator("#hostName").fill("内网 NAS 节点");
    await page.locator("#host").fill("192.168.1.20");
    await page.locator("#port").fill("2222");
    await page.locator("#username").fill("admin");
    await page.locator("#saveHost").click();
    await page.waitForTimeout(100);
    assert.equal(await page.locator("#hostList .host-item").count(), 2);
    console.log("CHECK 2 PASS: Single-button host rows & form #deleteHost verified");

    // Connect to host-prod-hk
    await page.locator('#hostList .host-item[data-host-id="host-prod-hk"] .host-row').click();
    await page.locator("#password").fill("demo-pass");
    await page.locator("#connect").click();
    await page.locator("#sessionStatus").filter({ hasText: "已连接" }).waitFor({ timeout: 10000 });
    await page.waitForTimeout(180);

    await page.locator(".close-tab").click();
    await checkDialogButtons("close");
    await page.click("#bs-confirm-cancel");
    assert.equal(await page.locator(".tab.active").count(), 1);

    // 3. Verify theme menu structure & full-chrome synchronization across Dark and Light themes!
    const themeBtn = page.locator("#terminalThemeButton");
    const statusChip = page.locator("#statusThemeChip");
    const themeMenu = page.locator("#terminalThemeMenu");
    const themeOpt = (id) => themeMenu.locator(`[data-theme="${id}"]`);

    await themeBtn.click();
    assert.equal(await themeMenu.getByRole("menuitemradio").count(), 11);
    for (const [label, names] of [
      ["深色", ["Nord", "Dracula", "Gruvbox Dark", "Atom One Dark", "Solarized Dark"]],
      ["浅色", ["Catppuccin Latte", "Solarized Light", "Rosé Pine Dawn", "Ayu Light", "GitHub Light Default"]],
    ]) {
      const group = themeMenu.getByRole("group", { name: label });
      assert.deepEqual(await group.getByRole("menuitemradio").allTextContents(), names);
    }

    const themeExpectations = [
      { id: "atom-one-dark", mode: "dark", termBg: "#21252b", barBg: "#181a1f", sideBg: "#1b1e24", name: "Atom One Dark" },
      { id: "catppuccin-latte", mode: "light", termBg: "#eff1f5", barBg: "#e6e9ef", sideBg: "#e6e9ef", name: "Catppuccin Latte" },
      { id: "nord", mode: "dark", termBg: "#2e3440", barBg: "#242933", sideBg: "#272c36", name: "Nord" },
      { id: "dracula", mode: "dark", termBg: "#282a36", barBg: "#1e1f29", sideBg: "#21222c", name: "Dracula" },
      { id: "solarized-light", mode: "light", termBg: "#fdf6e3", barBg: "#eee8d5", sideBg: "#f4eedb", name: "Solarized Light" },
      { id: "github-light", mode: "light", termBg: "#ffffff", barBg: "#f6f8fa", sideBg: "#f6f8fa", name: "GitHub Light Default" },
    ];

    for (const spec of themeExpectations) {
      if (await themeMenu.isHidden()) await themeBtn.click();
      await themeOpt(spec.id).click();
      await themeMenu.waitFor({ state: "hidden" });
      await page.waitForTimeout(220);

      const colors = await page.evaluate(() => ({
        theme: document.documentElement.dataset.theme,
        mode: document.documentElement.dataset.themeMode,
        headBg: getComputedStyle(document.querySelector(".workspace-head")).backgroundColor,
        statusBg: getComputedStyle(document.querySelector(".terminal-status")).backgroundColor,
        sidebarBg: getComputedStyle(document.querySelector(".sidebar")).backgroundColor,
        termBg: getComputedStyle(document.getElementById("terminalStack")).backgroundColor,
        activeTabBg: getComputedStyle(document.querySelector(".tab.active")).backgroundColor,
        chipName: document.getElementById("statusThemeName").textContent.trim(),
      }));

      assert.equal(colors.theme, spec.id, `dataset.theme for ${spec.id}`);
      assert.equal(colors.mode, spec.mode, `dataset.themeMode for ${spec.id}`);
      assert.equal(colors.termBg, hexToRgbCss(spec.termBg), `terminal bg for ${spec.id}`);
      assert.equal(colors.activeTabBg, hexToRgbCss(spec.termBg), `active tab seamlessly matches terminal bg for ${spec.id}`);
      assert.equal(colors.headBg, hexToRgbCss(spec.barBg), `top Tab Bar syncs for ${spec.id}`);
      assert.equal(colors.statusBg, hexToRgbCss(spec.barBg), `bottom Status Bar syncs for ${spec.id}`);
      assert.equal(colors.sidebarBg, hexToRgbCss(spec.sideBg), `sidebar syncs for ${spec.id}`);
      assert.equal(colors.chipName, spec.name, `status chip label for ${spec.id}`);
    }
    console.log("CHECK 3 PASS: Top Tab Bar, Active Tab, Bottom Status Bar, Sidebar & Terminal sync across all Dark/Light themes!");

    // 4. Test bottom status bar theme chip opens menu upward inside viewport
    await statusChip.click();
    await themeMenu.waitFor({ state: "visible" });
    const chipBox = await statusChip.boundingBox();
    const menuUpBox = await themeMenu.boundingBox();
    assert.ok(menuUpBox.y >= 4, "Bottom-triggered menu top inside viewport");
    assert.ok(menuUpBox.y + menuUpBox.height <= chipBox.y, "Bottom-triggered menu opens ABOVE status bar");
    await themeOpt("atom-one-dark").click();
    await themeMenu.waitFor({ state: "hidden" });
    await page.waitForTimeout(220);

    // Screenshot 1: Atom One Dark Split Workbench (Terminal + SFTP)
    await page.locator("#modeSplit").click();
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(SHOT_DIR, "e2e_01_atom_one_dark_split.png") });

    const viewport = await page.locator(".xterm-viewport").first().elementHandle();
    await page.click(".sidebar-foot .room-toggle");
    await page.waitForTimeout(220);
    assert.equal(await page.locator("#modeSplit").evaluate(el => el.classList.contains("active")), true);
    assert.equal(await page.locator("#sidebar").isVisible(), false);
    await page.locator("#fileTbody .directory").nth(2).hover();
    await page.waitForTimeout(220);
    await page.screenshot({ path: path.join(SHOT_DIR, "room-04-split.png") });
    await page.click("#fsLayout");
    assert.equal(await page.locator("#fileTbody .col-mode").first().isVisible(), true);
    await page.click("#fsLayout");
    await page.locator("#fileTbody .directory").nth(2).click();
    await page.locator("#fsBreadcrumb .cur").filter({ hasText: "configs" }).waitFor();
    await page.click("#fsUp");
    await page.locator("#fsBreadcrumb .cur").filter({ hasText: "bookstark" }).waitFor();
    await page.locator("#fsUploadInput").setInputFiles({ name: "test.txt", mimeType: "text/plain", buffer: Buffer.from("hello") });
    await page.locator("#transferCard .tr-ok").waitFor();
    await page.locator("#cabinetKeys #fsBatchDownload").click({ trial: true });
    await page.click("#transferClear");
    await page.locator("#transferCard").waitFor({ state: "hidden" });
    assert.ok(await page.locator("#transferToggle").isHidden());
    const handle = await page.locator("#splitHandle").boundingBox();
    await page.mouse.move(handle.x + 5, handle.y + handle.height / 2);
    await page.mouse.down();
    await page.mouse.move(handle.x - 75, handle.y + handle.height / 2);
    await page.mouse.up();
    assert.ok((await page.locator("#splitHandle").boundingBox()).x < handle.x - 60);
    await page.click("#mobileToggle");
    await page.locator("#hostList .host-row").first().click();
    await page.locator("#host").waitFor();
    await page.click("#sessions [role=tab]");
    await page.locator("#splitHandle").waitFor();
    await page.click("#roomSwitch");
    assert.equal(await viewport.evaluate(el => el.isConnected), true, "Changing skins doesn't replace xterm");
    assert.equal(await page.locator(".tab").count(), 1);

    // Screenshot 2: Catppuccin Latte Light Theme (Split + Open Theme Picker!)
    await themeBtn.click();
    await themeOpt("catppuccin-latte").click();
    await page.waitForTimeout(220);
    await themeBtn.click();
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(SHOT_DIR, "e2e_02_catppuccin_latte_theme_menu.png") });
    await page.keyboard.press("Escape");

    // Screenshot 3: Nord Terminal View
    await page.locator("#modeTerminal").click();
    await themeBtn.click();
    await themeOpt("nord").click();
    await page.waitForTimeout(220);
    await page.screenshot({ path: path.join(SHOT_DIR, "e2e_03_nord_terminal.png") });

    // Screenshot 4: Dracula Docker & Compose View (also verify theme trigger works inside Docker!)
    await page.locator("#modeDocker").click();
    await page.waitForTimeout(250);
    await themeBtn.click();
    await themeOpt("dracula").click();
    await page.waitForTimeout(260);
    const dkBg = await page.evaluate(() => getComputedStyle(document.getElementById("dockerWorkbench")).backgroundColor);
    assert.equal(dkBg, hexToRgbCss("#282a36"), "Docker workbench background matches Dracula!");
    await page.screenshot({ path: path.join(SHOT_DIR, "e2e_04_dracula_docker.png") });
    await page.click("#dkNewComposeBtn");
    await page.setViewportSize({ width: 320, height: 568 });
    const composeDialog = page.locator("dialog:has(#dkNewSubmit)");
    await composeDialog.waitFor();
    assert.ok(await composeDialog.evaluate(d => d.scrollWidth <= d.clientWidth), "Compose dialog fits on phone");
    await composeDialog.screenshot({ path: path.join(SHOT_DIR, "compose-mobile.png") });
    await page.click("#dkNewCancel");
    await page.setViewportSize({ width: 1440, height: 900 });

    await page.click(".sidebar-foot .room-toggle");
    const box = page.locator(".cargo-slot");
    await box.first().waitFor();
    assert.equal(await box.count(), 4);
    await page.waitForTimeout(280);
    await page.screenshot({ path: path.join(SHOT_DIR, "room-05-depot.png") });
    await box.first().click();
    await page.locator("#dkLogBody").filter({ hasText: "001" }).waitFor();
    assert.equal(await page.textContent("#cargoCpu"), "12.4%");
    assert.equal(await page.textContent("#cargoMem"), "256MiB");
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(SHOT_DIR, "room-05-docker.png") });
    await box.last().click();
    await page.locator("#dkLogBody").filter({ hasText: "004" }).waitFor();
    assert.equal(await page.textContent("#cargoCpu"), "—");
    assert.equal(await page.textContent("#dkDrStartStop"), "启动");
    await page.click("#dkDrawerClose");
    await page.selectOption("#cargoStack", "infra");
    assert.equal(await box.count(), 1);
    await page.selectOption("#cargoStack", "");
    await page.click("#dkFltRun");
    assert.equal(await box.count(), 3);
    await page.click("#dkFltAll");
    await page.click("#dkLayout");
    assert.equal(await page.locator(".dk-tbl-row").count(), 4);
    await page.click("#dkLayout");
    await page.click("#roomSwitch");
    assert.equal(await page.locator(".dk-tbl-row").count(), 4);
    assert.ok(!(await page.evaluate(() => window.__requests)).some(c => /docker (start|restart|rm|stop|exec)/.test(c)));
    console.log("PASS 3D SFTP navigation, Docker selection, logs, metrics, filters and list toggle");

    // Sidebar collapse exact 52px width check
    await page.locator("#modeTerminal").click();
    await page.locator("#sidebarToggle").click();
    await page.waitForTimeout(220);
    assert.equal(
      await page.locator("#sidebar").evaluate((el) => el.getBoundingClientRect().width),
      52,
      "Collapsed sidebar width must be 52px",
    );
    await page.locator("#sidebarToggle").click();
    await page.waitForTimeout(220);
    console.log("CHECK 4 PASS: Status-bar upward theme menu, Split/Docker theme sync & 52px collapse verified");

    // 5. Mobile responsive checks across 390, 320, 640 + Dark & Light mobile extra-keys sync!
    const mobileThemeBtn = page.locator("#mobileTerminalThemeButton");
    for (const [width, height] of [[390, 844], [320, 568], [640, 900]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(160);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `No horizontal overflow at ${width}px`);
      assert.equal(await themeBtn.isVisible(), false, `Desktop theme button hidden at ${width}px`);
      assert.equal(await mobileThemeBtn.isVisible(), true, `Mobile theme button visible at ${width}px`);
      for (const id of ["mobileViewToggle", "mobileDockerToggle"]) {
        assert.ok(await page.locator(`#${id} i`).isVisible(), `${id} icon visible at ${width}px`);
        assert.equal(await page.locator(`#${id} span`).isVisible(), false, `${id} span hidden at ${width}px`);
      }
      await mobileThemeBtn.click();
      const anchor = await mobileThemeBtn.boundingBox();
      const menuB = await themeMenu.boundingBox();
      const keysB = await page.locator("#extraKeys").boundingBox();
      assert.ok(menuB.y >= anchor.y + anchor.height && menuB.y <= anchor.y + anchor.height + 10, `Mobile menu anchor at ${width}px`);
      assert.ok(menuB.y + menuB.height <= keysB.y, `Mobile menu stays above #extraKeys at ${width}px`);
      await page.keyboard.press("Escape");
    }

    await page.setViewportSize({ width: 320, height: 568 });
    await page.locator(".close-tab").click();
    await checkDialogButtons("close-mobile");
    await page.click("#bs-confirm-cancel");

    // Mobile screenshots in Dark (Atom One Dark) and Light (Catppuccin Latte)
    await page.setViewportSize({ width: 390, height: 844 });
    await mobileThemeBtn.click();
    await themeOpt("atom-one-dark").click();
    await page.waitForTimeout(220);
    const darkExtraBg = await page.evaluate(() => getComputedStyle(document.getElementById("extraKeys")).backgroundColor);
    assert.equal(darkExtraBg, hexToRgbCss("#181a1f"), "Mobile extraKeys matches Atom One Dark");
    await page.screenshot({ path: path.join(SHOT_DIR, "e2e_06_mobile_dark.png") });

    await mobileThemeBtn.click();
    await themeOpt("catppuccin-latte").click();
    await page.waitForTimeout(220);
    const lightExtraBg = await page.evaluate(() => getComputedStyle(document.getElementById("extraKeys")).backgroundColor);
    assert.equal(lightExtraBg, hexToRgbCss("#e6e9ef"), "Mobile extraKeys matches Catppuccin Latte");
    await page.screenshot({ path: path.join(SHOT_DIR, "e2e_07_mobile_light.png") });
    console.log("CHECK 5 PASS: Mobile 320/390/640 responsive + Dark/Light extra-keys sync verified");

    await page.click("#mobileToggle");
    await page.click(".sidebar-foot .room-toggle");
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOT_DIR, "room-06-phone-terminal.png") });
    assert.equal(await page.locator(".xterm-viewport").first().isVisible(), true);
    await page.click("#mobileViewToggle");
    await page.screenshot({ path: path.join(SHOT_DIR, "room-07-phone-files.png") });
    await page.click("#mobileDockerToggle");
    await page.locator(".cargo-slot").first().waitFor();
    assert.equal(await box.count(), 2);
    await page.click("#cargoNext");
    assert.equal(await box.first().textContent(), "redis-cache");
    await page.screenshot({ path: path.join(SHOT_DIR, "room-08-phone-cargo.png") });
    await box.first().click();
    await page.locator("#dkLogBody").filter({ hasText: "003" }).waitFor();
    await page.screenshot({ path: path.join(SHOT_DIR, "room-09-phone-logs.png") });
    await page.click("#dkDrawerClose");
    for (const [width, height] of [[320, 568], [390, 844], [640, 900], [641, 380], [844, 390], [1024, 768], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await page.waitForFunction(w => innerWidth === w, width);
      for (const selector of [".workspace-head", "#cargoBay"]) {
        const [visible, total] = await page.locator(selector).evaluate(el => [el.clientWidth, el.scrollWidth]);
        assert.ok(visible && total <= visible + 1, `${selector} overflows at ${width}px (${total} > ${visible})`);
      }
      const key = page.locator(width <= 640 ? "#mobileDockerToggle" : "#modeDocker");
      const rect = await key.boundingBox();
      assert.ok(rect && rect.x >= 0 && rect.x + rect.width <= width, `Docker control visible at ${width}px`);
    }
    await page.click("#language");
    assert.match(await page.textContent("#cargoTotal"), /running/);
    await page.fill("#dkContainerSearch", "no-such-box");
    await page.locator(".cargo-empty").filter({ hasText: "No matching containers" }).waitFor();
    await page.fill("#dkContainerSearch", "");
    assert.equal(await box.count(), 4);
    console.log("PASS 3D console and Docker layout from 320px through 1440px, English filter and empty state");
    await page.locator(".close-tab").click();
    await checkDialogButtons("close-english-3d");
    await page.click("#bs-confirm-ok");
    await page.locator(".close-tab").waitFor({ state: "detached" });
    assert.deepEqual(errors, [], "Zero page/console errors expected");
    console.log("ALL CHECKS PASSED WITH ZERO ERRORS!");
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
