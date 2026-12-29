const symbols={
  play:'<path d="M6 4v16l14-8Z" fill="currentColor"/>',pause:'<path d="M7 5h3v14H7zm7 0h3v14h-3z" fill="currentColor"/>',
  prev:'<path d="M5 5v14M19 5 9 12l10 7Z"/>',next:'<path d="M19 5v14M5 5l10 7-10 7Z"/>',
  cc:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M10 10a2.5 2.5 0 1 0 0 4m8-4a2.5 2.5 0 1 0 0 4"/>',
  back:'<path d="M8 4 4 7l4 3M4 7h9a7 7 0 1 1-7 10"/><path d="M14 10h-3v3h1.5a1.5 1.5 0 0 1 0 3H11" stroke-width="1.3"/>',
  eye:'<path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  repeat:'<path d="M4 12V8a3 3 0 0 1 3-3h13l-3-3m3 3-3 3m3 4v4a3 3 0 0 1-3 3H4l3 3m-3-3 3-3"/>',
  screen:'<path d="M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5"/>',x:'<path d="M5 5l14 14M19 5 5 19"/>',
  help:'<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2.5-3 2-3 5m0 3h.01"/>',
  volume:'<path d="M3 9h4l5-4v14l-5-4H3ZM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute:'<path d="M3 9h4l5-4v14l-5-4H3Zm13 1 5 5m0-5-5 5"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',
  target:'<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2"/><path d="M2 12h3m14 0h3M12 2v3m0 14v3"/>',
  layers:'<path d="m3 8 9-5 9 5-9 5ZM3 12l9 5 9-5M3 16l9 5 9-5"/>',
  compare:'<path d="M12 3v18M9 5H3v14h6m6-14h6v14h-6M6 9l-2 3 2 3m12-6 2 3-2 3"/>',
  video:'<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4"/>',
  wheel:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.2"/><path d="M3.5 10.5 10 11m4 0 6.5-.5M12 15v6"/>',
  box:'<path d="M4 7 12 3l8 4v10l-8 4-8-4Zm0 0 8 4 8-4m-8 4v10"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  done:'<path d="m4 13 5 5 11-12"/>',
  arrows:'<path d="M4 12h16m-6-6 6 6-6 6"/>'
}
export const icon=k=>'<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.8" aria-hidden="true">'+(symbols[k]||'')+'</svg>'
export function icons(){for(const e of document.querySelectorAll('[data-icon]'))e.outerHTML=icon(e.dataset.icon)}
