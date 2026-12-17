const english = document.documentElement.lang.startsWith('en');
export const tr = (zh,en) => english ? en : zh;
export const byId = id => document.getElementById(id);
export function el(tag, className = '', text = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
}
export function icon(name) {
    const i = el('i','fa-solid fa-' + name);
    i.setAttribute('aria-hidden','true');
    return i;
}
export function button(label, action, className, symbol) {
    const b = el('button',className,label);
    b.type = 'button';
    b.onclick = action;
    if (symbol) b.prepend(icon(symbol));
    return b;
}
export function isStandalone() {
    return window.navigator?.standalone === true ||
        matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui), (display-mode: window-controls-overlay)').matches;
}
export function isSameOrigin(raw) {
    try { return new URL(raw, location.href).origin === location.origin; }
    catch { return false; }
}
export function link(label, url, className) {
    const a = el('a',className,label);
    a.href = url;
    if (!(isStandalone() && isSameOrigin(url))) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
    }
    return a;
}
// Bookmark URLs, unlike the internal resource links, come from user data.
export function webLink(raw) {
    try {
        const u = new URL(raw);
        if (u.protocol === 'http:' || u.protocol === 'https:') return u;
    } catch { /* Unusable links are displayed as text only. */ }
    return null;
}
let hideNotice;
export function notify(message,duration=3200) {
    const notice = byId('notice');
    notice.textContent = message;
    notice.hidden = false;
    clearTimeout(hideNotice);
    hideNotice = setTimeout(()=>notice.hidden = true, duration);
}
const owner = {'X-BookStark-Offline-Member': document.body.dataset.member};
export async function read(path, signal) {
    const res = await fetch(path, {headers: owner, cache:'no-store', signal});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    if (json.code !== 0 && !Array.isArray(json.tools)) throw new Error(json.message);
    return json;
}
export async function save(path, body, method = 'POST') {
    const res = await window.csrfFetch(path, {
        method, headers:{...owner,'Content-Type':'application/json'},
        offlinePolicy:'reject', body:JSON.stringify(body)
    });
    await window.BookStarkErrors.requireSaveSuccess(res.clone());
    return (await res.json()).data;
}
