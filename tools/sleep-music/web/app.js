"use strict";

const $ = id => document.getElementById(id);
const legacyKey = "miansheng-v1";
const savePrefix = "miansheng-v2.";
const favoritePrefix = savePrefix + "favorite.";
const importPrefix = savePrefix + "audio.";
const mixFields = ["scene", "master", "minutes", "fade", "frequency"];
const maxTracks = 8;
const embeddedImportBudget = 3 * 1024 * 1024;
const defaultMix = {
  name: scenePresets[0].name, minutes: 30, fade: 3, master: 35,
  frequency: "normal", tracks: sceneTracks(scenePresets[0])
};
const frequencies = { rare: "少量", normal: "适中", often: "频繁" };
const validTimes = [0, 15, 30, 60];
const validFades = [0, 1, 3, 5];
const sessionImports = new Map();
const previous = readValue(legacyKey, null);
const imports = Object.assign(Object.create(null), previous?.imports);
for (const [id, item] of readRecords(importPrefix)) {
  if (item && typeof item.name === "string" && item.persisted) imports[id] = item;
}
let mix = readMix();
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let motionScene = "";
let motionRequest = 0;
let captionTimer;
let saved = readFavorites();
let starting = false;
let engaged = false;
let playbackRequest = 0;
let libraryCategory = "全部";
let savePending;
const pendingMixFields = new Set();
let syncSequence = 0;
let copyRequest = 0;
const audio = new SleepAudio(() => stop("定时结束，播放已停止。"), renderTransport);

function sound(id) {
  if (Object.hasOwn(builtInSounds, id)) return builtInSounds[id];
  const item = imports[id];
  if (item) return { name: item.name, category: "我的音频", custom: id };
}

function idForName(name) {
  return [...Object.keys(builtInSounds), ...Object.keys(imports)].find(id => sound(id).name === name);
}

function sceneTracks(preset) {
  return Object.entries(preset.sounds).map(([id, volume]) => ({ id, volume, muted: false }));
}

function bounded(value, fallback) {
  return Number.isInteger(value) && value >= 0 && value <= 100 ? value : fallback;
}

function normalize(value) {
  return {
    name: typeof value.name === "string" ? value.name.slice(0, 60) : "自定义",
    minutes: validTimes.includes(value.minutes) ? value.minutes : 30,
    fade: validFades.includes(value.fade) ? value.fade : 3,
    master: bounded(value.master, 35),
    frequency: Object.hasOwn(frequencies, value.frequency) ? value.frequency : "normal",
    tracks: Array.isArray(value.tracks)
      ? value.tracks.filter((item, index, items) => item && sound(item.id) && items.findIndex(other => other?.id === item.id) === index)
        .slice(0, maxTracks).map(item => ({ id: item.id, volume: bounded(item.volume, 25), muted: Boolean(item.muted) }))
      : []
  };
}

function readValue(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) return JSON.parse(raw);
  } catch (_) {}
  return fallback;
}

function readRecords(prefix) {
  const result = [];
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (key?.startsWith(prefix)) result.push([key.slice(prefix.length), readValue(key, undefined)]);
    }
  } catch (_) {}
  return result;
}

const mixStorageKey = field => savePrefix + "mix." + field;

function readMix() {
  const result = { ...(previous?.mix || defaultMix) };
  for (const field of mixFields) {
    const value = readValue(savePrefix + "mix." + field, undefined);
    if (field === "scene") {
      if (value && typeof value.name === "string" && Array.isArray(value.tracks)) {
        result.name = value.name;
        result.tracks = value.tracks;
      }
    } else if (value !== undefined) {
      result[field] = value;
    }
  }
  return normalize(result);
}

function validFavorite(entry) {
  return entry?.mix && Array.isArray(entry.mix.tracks);
}

function readFavorites() {
  const entries = new Map();
  // The old array stays read-only, so its positions are stable legacy IDs.
  if (Array.isArray(previous?.saved)) {
    previous.saved.forEach((entry, index) => {
      const id = "legacy-" + index;
      if (validFavorite(entry)) entries.set(id, { ...entry, id, createdAt: 0 });
    });
  }
  for (const [id, entry] of readRecords(favoritePrefix)) {
    if (entry === null) entries.delete(id);
    else if (validFavorite(entry)) entries.set(id, { ...entry, id });
  }
  return [...entries.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) ||
    a.id.localeCompare(b.id, "en", { numeric: true }));
}

function makeId(prefix) {
  return prefix + Array.from(crypto.getRandomValues(new Uint8Array(12)),
    value => value.toString(16).padStart(2, "0")).join("");
}

function writeValue(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (_) {
    notice("设备存储不可用，可以复制配方留存。");
    return false;
  }
}

function deleteFavorite(entry) {
  if (entry.id.startsWith("legacy-")) return writeValue(favoritePrefix + entry.id, null);
  try {
    localStorage.removeItem(favoritePrefix + entry.id);
    return true;
  } catch (_) {
    notice("设备存储不可用，收藏未移除。");
    return false;
  }
}

function flushMix() {
  clearTimeout(savePending);
  savePending = undefined;
  for (const field of pendingMixFields) {
    const value = field === "scene" ? { name: mix.name, tracks: mix.tracks } : mix[field];
    writeValue(mixStorageKey(field), value);
  }
  pendingMixFields.clear();
}

function persistMix(fields, immediate = false) {
  for (const field of fields) pendingMixFields.add(field);
  if (immediate) flushMix();
  else {
    clearTimeout(savePending);
    savePending = setTimeout(flushMix, 180);
  }
}

function notice(text) {
  $("status").textContent = text;
}

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, action, label) {
  const node = el("button", text);
  node.type = "button";
  if (label) node.setAttribute("aria-label", label);
  node.addEventListener("click", action);
  return node;
}

function formatRecipe(value, forCopy = false) {
  const levels = value.tracks.map(track => {
    let item = sound(track.id).name + " " + track.volume + "%";
    if (track.muted) item += "（静音）";
    return item;
  }).join(" + ");
  if (!forCopy) return levels || "添加声音后生成配方";
  const time = value.minutes ? value.minutes + " 分钟" : "持续播放";
  const parts = [value.name.replace(/[|｜]/g, " ").trim(), levels, time,
    "淡出 " + value.fade + " 分钟", "总音量 " + value.master + "%"];
  if (value.tracks.some(item => item.id === "thunder")) parts.push("雷声 " + frequencies[value.frequency]);
  return parts.join("｜");
}

function parseRecipe(text) {
  // Keep user-supplied names intact. Only fold full-width numbers in settings.
  const digits = value => value.replace(/[０-９]/g, digit => String(digit.charCodeAt(0) - 0xff10));
  const parts = text.trim().split(/[|｜]/).map((item, i) => i < 2 ? item.trim() : digits(item.trim()));
  if (parts.length < 3 || !parts[0] || parts[0].length > 60) {
    throw Error("格式示例：窗边小雨｜雨声 60% + 棕噪声 15%｜30 分钟");
  }
  // Older imports may contain a full-width plus in the track name.
  const items = parts[1].replace(/([%％)）])\s*＋/g, "$1+").split("+");
  if (items.length > maxTracks) throw Error("最多可同时使用 8 个声音。");
  const tracks = items.map(item => {
    const match = item.trim().match(/^(.+?)\s*([0-9０-９]{1,3})\s*[%％](?:[（(](静音)[）)])?$/);
    if (!match) throw Error("每一轨需要名称和音量，例如「雨声 60%」。");
    const id = idForName(match[1].trim());
    if (!id) throw Error("找不到声音「" + match[1].trim() + "」。如为本地音频，请先导入。");
    const volume = Number(digits(match[2]));
    if (volume > 100) throw Error("音量应为 0% 到 100%。");
    return { id, volume, muted: Boolean(match[3]) };
  });
  if (new Set(tracks.map(track => track.id)).size !== tracks.length) throw Error("同一个声音只能出现一次。");
  const minutes = parts[2] === "持续播放" ? 0 : Number(parts[2].match(/^(15|30|60)\s*分钟$/)?.[1]);
  if (!validTimes.includes(minutes)) throw Error("时长可填 15、30、60 分钟或「持续播放」。");
  const next = { ...defaultMix, name: parts[0], tracks, minutes };
  for (const extra of parts.slice(3)) {
    const fade = extra.match(/^淡出\s*([0135])\s*分钟$/);
    const master = extra.match(/^总音量\s*(\d{1,3})\s*[%％]$/);
    const frequency = extra.match(/^雷声\s*(少量|适中|频繁)$/);
    if (fade) next.fade = Number(fade[1]);
    else if (master && Number(master[1]) <= 100) next.master = Number(master[1]);
    else if (frequency) next.frequency = Object.keys(frequencies).find(key => frequencies[key] === frequency[1]);
    else throw Error("无法识别「" + extra + "」。");
  }
  return next;
}

function renderInfo() {
  $("recipe-summary").textContent = formatRecipe(mix);
  $("copy-recipe").disabled = !mix.tracks.length;
  $("favorite").disabled = !mix.tracks.length;
  $("master").value = mix.master;
  $("master-value").value = mix.master + "%";
  $("fade").value = mix.fade;
  $("fade").disabled = !mix.minutes;
  $("timers").querySelectorAll("button").forEach(node => {
    node.setAttribute("aria-pressed", Number(node.dataset.minutes) === mix.minutes);
  });
  renderTransport();
}

function renderTransport() {
  const play = $("play");
  if (!play) return;
  const remaining = audio.remaining;
  if (remaining !== null) {
    const seconds = Math.ceil(remaining);
    $("remaining").textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  } else {
    $("remaining").textContent = mix.minutes ? mix.minutes + " 分钟" : "持续播放";
  }
  // Let people pause as soon as a layer is audible, even if another file
  // (or a previous mix) is still waiting on the workspace.
  if (starting && audio.isPlaying) starting = false;
  const playing = audio.isPlaying || (engaged && audio.context?.state === "running");
  play.textContent = starting ? "正在加载…" : playing ? "Ⅱ　暂停" : engaged ? "▶　继续" : "▶　播放";
  play.disabled = starting || !mix.tracks.length;
  $("stop").hidden = !engaged && !starting;
}

function renderMotion() {
  const art = $("hero").dataset.art;
  const canPlay = art && art !== "noise" && !$("player").hidden && !reducedMotion.matches && !document.hidden;
  const next = canPlay ? art : "";
  if (motionScene === next) return;
  motionScene = next;
  const request = ++motionRequest;
  const video = $("scene-motion");
  video.hidden = true;
  if (!next) {
    video.pause();
    video.removeAttribute("src");
    video.load();
    return;
  }
  const embedded = $("motion-" + next)?.textContent.trim();
  video.muted = true;
  video.src = embedded ? "data:video/mp4;base64," + embedded : "./media/" + next + ".mp4";
  video.play().then(() => {
    if (motionRequest === request) video.hidden = false;
  }).catch(() => {
    if (motionRequest === request && video.paused) {
      motionScene = "";
      video.removeAttribute("src");
      video.load();
    }
  });
}

function showSceneCaption() {
  const caption = $("scene-caption");
  clearTimeout(captionTimer);
  caption.classList.remove("is-faded");
  captionTimer = setTimeout(() => caption.classList.add("is-faded"), 10000);
}

function renderScene() {
  const preset = scenePresets.find(item => item.name === mix.name);
  const art = preset?.art || "noise";
  $("hero").className = "hero art " + art;
  $("hero").dataset.art = art;
  $("scene-name").textContent = mix.name;
  $("scene-description").textContent = preset?.description || "使用你的声音配方。";
  showSceneCaption();
  renderMotion();
  $("scenes").querySelectorAll("button").forEach(node => {
    node.setAttribute("aria-pressed", node.dataset.scene === mix.name);
  });
}

function renderTracks() {
  $("tracks").replaceChildren();
  if (!mix.tracks.length) $("tracks").append(el("p", "还没有声音。点「添加声音」开始混音。", "muted"));
  for (const track of mix.tracks) {
    const info = sound(track.id);
    const row = el("div", undefined, "track");
    row.dataset.track = track.id;
    const toggle = button(track.muted ? "静" : "响", () => {
      track.muted = !track.muted;
      toggle.textContent = track.muted ? "静" : "响";
      toggle.setAttribute("aria-pressed", track.muted);
      audio.setGain(track, info);
      renderInfo();
      persistMix(["scene"], true);
    }, "静音：" + info.name);
    toggle.className = "mute";
    toggle.setAttribute("aria-pressed", track.muted);
    const control = el("div", undefined, "track-control");
    const label = el("label", info.name);
    const slider = el("input");
    slider.id = "level-" + track.id;
    slider.type = "range";
    slider.min = 0;
    slider.max = 100;
    slider.value = track.volume;
    label.htmlFor = slider.id;
    const value = el("output", track.volume + "%");
    value.htmlFor = slider.id;
    slider.addEventListener("input", () => {
      track.volume = Number(slider.value);
      value.value = track.volume + "%";
      audio.setGain(track, info);
      renderInfo();
      persistMix(["scene"]);
    });
    const level = el("div", undefined, "slider-row");
    level.append(slider, value);
    control.append(label, level);
    if (track.id === "thunder") {
      const thunder = el("label", "出现频率 ", "thunder");
      const select = el("select");
      select.setAttribute("aria-label", "远雷出现频率");
      for (const [key, title] of Object.entries(frequencies)) {
        const option = el("option", title);
        option.value = key;
        select.add(option);
      }
      select.value = mix.frequency;
      select.addEventListener("change", () => {
        mix.frequency = audio.frequency = select.value;
        persistMix(["frequency"], true);
      });
      thunder.append(select);
      control.append(thunder);
    }
    const remove = button("×", () => {
      const index = mix.tracks.indexOf(track);
      mix.tracks = mix.tracks.filter(item => item !== track);
      if (!mix.tracks.length) stop();
      renderTracks();
      renderInfo();
      changeMix();
      const remaining = $("tracks").querySelectorAll(".remove");
      (remaining[index] || remaining[index - 1] || $("add-sound")).focus();
    }, "移除：" + info.name);
    remove.className = "remove";
    row.append(toggle, control, remove);
    $("tracks").append(row);
  }
}

function useMix(next, { keepTimer = false } = {}) {
  mix = normalize(next);
  if (!mix.tracks.length) stop();
  if (engaged) {
    audio.level(mix.master);
    if (!keepTimer) audio.time(mix.minutes, mix.fade);
  }
  renderScene();
  renderTracks();
  renderInfo();
  changeMix(keepTimer ? ["scene"] : mixFields);
}

async function readImport(id) {
  const bytes = sessionImports.get(id);
  if (bytes) return bytes.slice().buffer;
  if (imports[id]?.embedded) {
    return Uint8Array.from(atob(imports[id].embedded), value => value.charCodeAt(0)).buffer;
  }
  const loaded = await window.BookStark?.files?.read("audio/" + id);
  if (!(loaded instanceof Uint8Array)) throw Error("请重新导入这个本地音频");
  return loaded.slice().buffer;
}

async function syncAudio() {
  const sequence = ++syncSequence;
  const failed = await audio.sync(mix.tracks, sound, readImport, mix.frequency);
  if (!engaged || sequence !== syncSequence) return;
  if (failed.length) notice(failed.map(item => item.name + "：" + item.error.message).join("；"));
  if (!audio.layers.size) await stop();
  renderTransport();
}

function changeMix(fields = ["scene"]) {
  persistMix(fields, true);
  if (engaged) syncAudio();
}

async function stop(message = "") {
  playbackRequest++;
  starting = false;
  engaged = false;
  const paused = audio.stop();
  renderTransport();
  if (message) notice(message);
  try {
    await paused;
  } catch (_) {
    // The tracks and timer have already been removed.
  }
  renderTransport();
}

async function playToggle() {
  if (starting) return;
  renderMotion();
  if (audio.isPlaying) {
    try {
      await audio.pause();
    } catch (_) {
      notice("当前设备无法暂停，请使用停止。");
    }
    renderTransport();
    return;
  }
  const request = ++playbackRequest;
  starting = true;
  renderTransport();
  notice("");
  try {
    await audio.resume();
    if (request !== playbackRequest) {
      // A stopped request may resolve after the user has started another mix.
      if (!engaged && !starting) await audio.stop();
      return;
    }
    if (audio.context.state !== "running") throw Error("点播放继续启用声音。");
    if (!engaged) {
      engaged = true;
      audio.level(mix.master);
      audio.time(mix.minutes, mix.fade);
      await syncAudio();
    }
  } catch (error) {
    if (request === playbackRequest) await stop(error.message || "播放失败。");
  } finally {
    if (request === playbackRequest) starting = false;
    renderTransport();
  }
}

function addSound(id) {
  if (mix.tracks.some(item => item.id === id)) return;
  if (mix.tracks.length >= maxTracks) {
    $("import-status").textContent = "最多混合 8 个声音。先移除一个声轨再添加。";
    return;
  }
  mix.tracks.push({ id, volume: id === "thunder" ? 8 : 22, muted: false });
  renderLibrary();
  renderTracks();
  renderInfo();
  changeMix();
}

function renderLibrary() {
  const entries = [...Object.keys(builtInSounds), ...Object.keys(imports)];
  const categories = ["全部", ...new Set(entries.map(id => sound(id).category))];
  $("library-tabs").replaceChildren(...categories.map(category => {
    const tab = button(category, () => {
      libraryCategory = category;
      renderLibrary();
      $("library-tabs").querySelector('[aria-pressed="true"]')?.focus();
    });
    tab.setAttribute("aria-pressed", category === libraryCategory);
    return tab;
  }));
  const visible = entries.filter(id => libraryCategory === "全部" || sound(id).category === libraryCategory);
  $("library-list").replaceChildren(...visible.map(id => {
    const info = sound(id);
    const added = mix.tracks.some(track => track.id === id);
    const row = el("div", undefined, "library-item");
    const label = el("div", info.name);
    if (id === "thunder") label.append(el("small", "低音量 · 随机出现", "muted"));
    if (id === "roof") label.append(el("small", "雨声实录的滤波版", "muted"));
    const add = button(added ? "✓ 已添加" : "＋ 添加", () => {
      addSound(id);
      $("library-list").querySelector('[data-id="' + id + '"]')?.focus();
    }, (added ? "已添加：" : "添加：") + info.name);
    add.dataset.id = id;
    add.setAttribute("aria-disabled", added);
    row.append(label, add);
    return row;
  }));
}

async function importAudio(file) {
  if (!file) return;
  $("local-file").value = "";
  const status = $("import-status");
  if (file.size > 12 * 1024 * 1024) {
    status.textContent = "文件超过 12 MB。";
    return;
  }
  if (Object.keys(imports).length >= 30) {
    status.textContent = "本地声音库已达到 30 个文件。";
    return;
  }
  const targetMix = mix;
  $("local-file").disabled = true;
  status.textContent = "正在读取音频…";
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const Decoder = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const decoder = new Decoder(1, 1, 24000);
    const decoded = await decoder.decodeAudioData(bytes.slice().buffer);
    if (decoded.duration > 900) throw Error("请选取不超过 15 分钟的音频。");
    const id = makeId("local-");
    const nameBase = file.name.replace(/\.[^.]+$/, "").replace(/[|｜+＋%％()（）\s]+/g, " ").trim().slice(0, 36) || "本地音频";
    let name = nameBase;
    for (let number = 2; idForName(name); number++) name = nameBase + " " + number;
    let persisted = false;
    let embedded;
    const used = Object.values(imports).reduce((total, item) => total + (item.embedded?.length || 0), 0);
    if (used + Math.ceil(bytes.length / 3) * 4 <= embeddedImportBudget) {
      const chunks = [];
      for (let offset = 0; offset < bytes.length; offset += 24576) {
        chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 24576)));
      }
      embedded = btoa(chunks.join(""));
      persisted = true;
    } else if (window.BookStark?.files?.write) {
      try {
        await BookStark.files.mkdir("audio");
      } catch (_) {
        // The folder may already exist.
      }
      try {
        await BookStark.files.write("audio/" + id, bytes);
        persisted = true;
      } catch (_) {
        // Offline browsers can still mix a selected file for this session.
      }
    }
    if (persisted && !writeValue(importPrefix + id, { name, persisted, embedded })) {
      // Keep the selected audio available here; don't claim the library entry
      // was saved, or remove any previously written workspace file.
      persisted = false;
      embedded = undefined;
    }
    imports[id] = { name, persisted, embedded };
    sessionImports.set(id, bytes);
    libraryCategory = "我的音频";
    renderLibrary();
    if (targetMix === mix) addSound(id);
    status.textContent = embedded ? "已导入，可离线重播。"
      : persisted ? "已导入并保存到工作区。断网时可重新选择文件播放。"
      : "已导入本次会话。下次打开时可重新选择这个文件。";
    if (targetMix !== mix) {
      status.textContent += "配方已切换，可从「我的音频」手动添加。";
      notice(status.textContent);
    } else if (!mix.tracks.some(track => track.id === id)) {
      status.textContent += "当前已满 " + maxTracks + " 轨，未加入混音。移除一轨后可从「我的音频」添加。";
    }
  } catch (error) {
    status.textContent = error?.message?.includes("15 分钟") ? error.message : "此文件无法解码，请试试 MP3、WAV 或 M4A。";
  } finally {
    $("local-file").disabled = false;
  }
}

function renderSaved() {
  const list = $("saved-list");
  list.replaceChildren();
  if (!saved.length) list.append(el("p", "收藏一个混音，或在右上角粘贴一行配方。", "muted"));
  for (const item of saved) {
    const recipe = normalize(item.mix);
    const row = el("article", undefined, "saved-item");
    row.append(el("h2", recipe.name), el("p", formatRecipe(recipe)));
    if (item.note) row.append(el("p", item.note, "muted"));
    if (recipe.tracks.length < item.mix.tracks.length) {
      row.append(el("p", "部分本地音频未随配方保存。", "muted"));
    }
    const actions = el("div", undefined, "saved-actions");
    let removeArmed = false;
    actions.append(button("载入", () => {
      useMix(recipe);
      showView("player");
    }), button("复制配方", () => copyRecipe(recipe)), button("移除收藏", event => {
      const action = event.currentTarget;
      if (!removeArmed) {
        removeArmed = true;
        action.focus();
        action.textContent = "确认移除";
        return;
      }
      if (!deleteFavorite(item)) return;
      const index = saved.indexOf(item);
      saved = saved.filter(entry => entry.id !== item.id);
      renderSaved();
      const remaining = list.querySelectorAll(".saved-actions button:last-child");
      (remaining[index] || remaining[index - 1] || $("paste-recipe")).focus();
    }));
    const remove = actions.lastChild;
    const cancelRemove = () => {
      removeArmed = false;
      remove.textContent = "移除收藏";
    };
    remove.addEventListener("blur", cancelRemove);
    remove.addEventListener("keydown", event => {
      if (event.key === "Escape") cancelRemove();
    });
    actions.firstChild.disabled = !recipe.tracks.length;
    actions.children[1].disabled = !recipe.tracks.length;
    row.append(actions);
    list.append(row);
  }
}

function showView(name) {
  copyRequest++;
  const player = name === "player";
  if (player && $("player").hidden) showSceneCaption();
  $("player").hidden = !player;
  $("recipes").hidden = player;
  $("show-player").setAttribute("aria-pressed", player);
  $("show-recipes").setAttribute("aria-pressed", !player);
  renderMotion();
  if (!player) renderSaved();
}

function openText(copy, value = "") {
  copyRequest++;
  $("text-title").textContent = copy ? "复制配方" : "粘贴配方";
  $("recipe-text").readOnly = copy;
  $("recipe-text").value = value;
  $("recipe-error").textContent = "";
  $("apply-text").hidden = copy;
  $("text-dialog").showModal();
  $("recipe-text").focus();
  if (copy) $("recipe-text").select();
}

async function copyRecipe(value) {
  // Clipboard permission may resolve after another view or dialog has opened.
  const request = ++copyRequest;
  const text = formatRecipe(value, true);
  try {
    await navigator.clipboard.writeText(text);
    if (request === copyRequest) notice("已复制一行配方。");
  } catch (_) {
    if (request === copyRequest) openText(true, text);
  }
}

for (const preset of scenePresets) {
  const scene = button(preset.name, () => useMix({ ...mix, name: preset.name, tracks: sceneTracks(preset) }, { keepTimer: true }));
  scene.className = "scene art " + preset.art;
  scene.dataset.scene = preset.name;
  $("scenes").append(scene);
}

for (const [label, title, author, href, license] of [...soundCredits, ...motionCredits]) {
  const row = el("li", label + " · " + author + " · ");
  const link = el("a", title);
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  const licenseURLs = {
    "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
    "CC BY 3.0": "https://creativecommons.org/licenses/by/3.0/",
    "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
    "Pexels 许可": "https://www.pexels.com/license/"
  };
  if (licenseURLs[license]) {
    const licenseLink = el("a", license);
    licenseLink.href = licenseURLs[license];
    licenseLink.target = "_blank";
    licenseLink.rel = "noopener noreferrer";
    row.append(link, " · ", licenseLink);
  } else {
    row.append(link, " · " + license);
  }
  $("credits").append(row);
}

document.querySelectorAll("[data-close]").forEach(node => node.addEventListener("click", () => node.closest("dialog").close()));
$("show-player").addEventListener("click", () => showView("player"));
$("show-recipes").addEventListener("click", () => showView("recipes"));
$("play").addEventListener("click", playToggle);
$("stop").addEventListener("click", () => stop());
reducedMotion.addEventListener("change", renderMotion);
$("add-sound").addEventListener("click", () => {
  copyRequest++;
  $("import-status").textContent = "";
  renderLibrary();
  $("library").showModal();
});
$("local-file").addEventListener("change", event => importAudio(event.target.files[0]));
$("master").addEventListener("input", event => {
  mix.master = Number(event.target.value);
  audio.level(mix.master);
  renderInfo();
  persistMix(["master"]);
});
$("timers").addEventListener("click", event => {
  const selected = event.target.closest("button[data-minutes]");
  if (!selected) return;
  mix.minutes = Number(selected.dataset.minutes);
  if (engaged) audio.time(mix.minutes, mix.fade);
  renderInfo();
  persistMix(["minutes"], true);
});
$("fade").addEventListener("change", event => {
  mix.fade = Number(event.target.value);
  if (engaged) {
    const minutes = (audio.remaining ?? mix.minutes * 60) / 60;
    audio.time(minutes, mix.fade);
  }
  renderInfo();
  persistMix(["fade"], true);
});
$("favorite").addEventListener("click", () => {
  copyRequest++;
  $("recipe-name").value = mix.name;
  $("recipe-note").value = "";
  $("save-error").textContent = "";
  $("save-fallback").hidden = true;
  $("save-dialog").showModal();
});
function favoriteName() {
  return $("recipe-name").value.replace(/[|｜]/g, " ").trim();
}
$("recipe-name").addEventListener("input", () => {
  if (!$("save-fallback").hidden) {
    $("save-fallback").value = formatRecipe({ ...mix, name: favoriteName() || mix.name }, true);
  } else {
    $("save-error").textContent = "";
  }
});
$("save-form").addEventListener("submit", event => {
  event.preventDefault();
  const name = favoriteName();
  if (!name) {
    $("save-error").textContent = "请填写有效的配方名称。";
    $("recipe-name").focus();
    return;
  }
  const entry = {
    id: makeId("recipe-"), createdAt: Date.now(),
    mix: { ...mix, name, tracks: mix.tracks.map(track => ({ ...track })) },
    note: $("recipe-note").value.trim()
  };
  if (!writeValue(favoritePrefix + entry.id, entry)) {
    $("save-error").textContent = "配方未收藏。请检查存储空间后重试，或复制下方配方（不含备注）。";
    const fallback = $("save-fallback");
    fallback.value = formatRecipe(entry.mix, true);
    fallback.hidden = false;
    fallback.focus();
    fallback.select();
    return;
  }
  saved.unshift(entry);
  $("save-dialog").close();
  notice("已收藏「" + name + "」。");
});
$("copy-recipe").addEventListener("click", () => copyRecipe(mix));
$("paste-recipe").addEventListener("click", () => openText(false));
$("text-form").addEventListener("submit", event => {
  event.preventDefault();
  try {
    const next = parseRecipe($("recipe-text").value);
    useMix(next);
    $("text-dialog").close();
    showView("player");
    notice("已载入配方。");
  } catch (error) {
    $("recipe-error").textContent = error.message;
  }
});
window.addEventListener("storage", event => {
  if (event.storageArea && event.storageArea !== localStorage) return;
  if (event.key?.startsWith(importPrefix)) {
    const item = readValue(event.key, null);
    if (!item?.persisted || typeof item.name !== "string") return;
    imports[event.key.slice(importPrefix.length)] = item;
    if ($("library").open) renderLibrary();
  } else if (event.key === null || event.key.startsWith(favoritePrefix)) {
    saved = readFavorites();
  } else {
    return;
  }
  if (!$("recipes").hidden) renderSaved();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && savePending) flushMix();
  renderMotion();
});
window.addEventListener("pagehide", () => {
  if (savePending) flushMix();
});
setInterval(() => {
  if (engaged) renderTransport();
}, 400);

renderScene();
renderTracks();
renderInfo();
