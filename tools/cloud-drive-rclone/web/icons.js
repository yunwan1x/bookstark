(() => {
  'use strict';

  const PROVIDER_SVG = {
    onedrive: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M9.6 8.2a5.1 5.1 0 0 1 9.5 1.85 3.6 3.6 0 0 1-.4 7.15H7.2a4.1 4.1 0 0 1-.55-8.16A5.1 5.1 0 0 1 9.6 8.2Z" fill="#0EA5E9"/>
      <path d="M14.3 10.6a4.15 4.15 0 0 1 7.45 2.45 3.25 3.25 0 0 1-3.25 3.35H10.9a3.5 3.5 0 0 1-.2-6.99 4.2 4.2 0 0 1 3.6 1.19Z" fill="#2563EB"/>
      <path d="M6.7 10.7a3.6 3.6 0 0 1 6.75.45 3 3 0 0 1-.25 5.95H6.8a3.2 3.2 0 0 1-.1-6.4Z" fill="#38BDF8"/>
    </svg>`,
    drive: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M8.4 4h7.2l6.1 10.6-3.6 6.2H11l3.6-6.2L8.4 4Z" fill="#FBBC04"/>
      <path d="M8.4 4 2.3 14.6l3.6 6.2 6.1-10.6L8.4 4Z" fill="#34A853"/>
      <path d="M5.9 20.8h12.2l3.6-6.2H9.5l-3.6 6.2Z" fill="#4285F4"/>
      <path d="M15.6 4h-3.6l3.6 6.2 2.5-4.3L15.6 4Z" fill="#EA4335" opacity=".9"/>
    </svg>`,
    alipan: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.2" y="2.2" width="19.6" height="19.6" rx="5.5" fill="url(#aliGrad)"/>
      <path d="M12 6.6 17.5 16.2H14.6L12 11.4l-2.6 4.8H6.5L12 6.6Z" fill="#FFFFFF"/>
      <circle cx="12" cy="15.3" r="1.4" fill="#C7D2FE"/>
      <defs><linearGradient id="aliGrad" x1="2" y1="2" x2="22" y2="22"><stop stop-color="#6366F1"/><stop offset="1" stop-color="#4338CA"/></linearGradient></defs>
    </svg>`,
    baidupan: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7.6 18.6h9.6a3.7 3.7 0 0 0 .55-7.35A5.3 5.3 0 0 0 7.7 9.6a3.9 3.9 0 0 0-.1 9Z" fill="#06A7FF"/>
      <circle cx="9.6" cy="13.8" r="1.65" fill="#FFFFFF"/>
      <circle cx="14.5" cy="13.8" r="1.65" fill="#FFFFFF"/>
      <circle cx="12.1" cy="11.1" r="1.35" fill="#FF4D4F"/>
    </svg>`,
    pan115: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.2" y="2.2" width="19.6" height="19.6" rx="5.5" fill="url(#p115Grad)"/>
      <text x="12" y="15.1" text-anchor="middle" fill="#FFFFFF" font-family="Inter,system-ui,sans-serif" font-size="8.6" font-weight="800" letter-spacing="-0.4">115</text>
      <defs><linearGradient id="p115Grad" x1="2" y1="2" x2="22" y2="22"><stop stop-color="#38BDF8"/><stop offset="1" stop-color="#1D4ED8"/></linearGradient></defs>
    </svg>`,
    pan123: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.2" y="2.2" width="19.6" height="19.6" rx="5.5" fill="url(#p123Grad)"/>
      <text x="12" y="15.1" text-anchor="middle" fill="#FFFFFF" font-family="Inter,system-ui,sans-serif" font-size="8.5" font-weight="800" letter-spacing="-0.4">123</text>
      <defs><linearGradient id="p123Grad" x1="2" y1="2" x2="22" y2="22"><stop stop-color="#60A5FA"/><stop offset="1" stop-color="#4F46E5"/></linearGradient></defs>
    </svg>`,
    webdav: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.2" fill="#0D9488"/>
      <ellipse cx="12" cy="12" rx="4.2" ry="9" stroke="#CCFBF1" stroke-width="1.5"/>
      <path d="M3.2 9.2h17.6M3.2 14.8h17.6" stroke="#CCFBF1" stroke-width="1.5"/>
      <circle cx="12" cy="12" r="9.2" stroke="#0F766E" stroke-width="1"/>
    </svg>`,
    sftp: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="2.5" y="3.5" width="19" height="17" rx="4.5" fill="#4F46E5"/>
      <rect x="2.5" y="3.5" width="19" height="17" rx="4.5" fill="url(#sftpGrad)"/>
      <path d="m7.5 9.2 3.3 2.8-3.3 2.8" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M12.5 14.8h4" stroke="#C7D2FE" stroke-width="2" stroke-linecap="round"/>
      <defs><linearGradient id="sftpGrad" x1="3" y1="3" x2="21" y2="21"><stop stop-color="#6366F1"/><stop offset="1" stop-color="#3730A3"/></linearGradient></defs>
    </svg>`,
    smb: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 7.2A2.2 2.2 0 0 1 5.2 5h4.1c.6 0 1.15.27 1.52.73l1.02 1.27h6.96A2.2 2.2 0 0 1 21 9.2v8.1a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 17.3V7.2Z" fill="#F59E0B"/>
      <path d="M3 9.5h18v7.8a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 17.3V9.5Z" fill="#FBBF24"/>
      <circle cx="10" cy="14.2" r="1.35" fill="#78350F"/>
      <circle cx="14.6" cy="12.6" r="1.35" fill="#78350F"/>
      <circle cx="14.6" cy="15.9" r="1.35" fill="#78350F"/>
      <path d="M11.2 13.8 13.4 13m-2.2 1.6 2.2.8" stroke="#78350F" stroke-width="1.3" stroke-linecap="round"/>
    </svg>`,
    s3: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 7.5 6.8 18.6a2 2 0 0 0 1.97 1.68h6.46a2 2 0 0 0 1.97-1.68L19 7.5H5Z" fill="#EA580C"/>
      <ellipse cx="12" cy="7.5" rx="7" ry="2.6" fill="#FB923C"/>
      <ellipse cx="12" cy="7.5" rx="4.4" ry="1.3" fill="#9A3412" opacity=".45"/>
      <path d="M8.5 7.2c0-2.1 1.57-3.7 3.5-3.7s3.5 1.6 3.5 3.7" stroke="#C2410C" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M6.1 12.2c2 .9 9.8.9 11.8 0" stroke="#FED7AA" stroke-width="1.3" stroke-linecap="round" opacity=".8"/>
    </svg>`,
    dropbox: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7.5 4 2.5 7.2 7.5 10.4 12 7.2 7.5 4Zm9 0L12 7.2l4.5 3.2 5-3.2L16.5 4ZM2.5 13.6l5 3.2 4.5-3.2-4.5-3.2-5 3.2Zm14-3.2L12 13.6l4.5 3.2 5-3.2-5-3.2ZM7.5 18l4.5 3 4.5-3-4.5-3-4.5 3Z" fill="#0061FF"/>
    </svg>`,
    unknown: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7.5 18h9.8a3.7 3.7 0 0 0 .5-7.36A5.2 5.2 0 0 0 7.7 9.2 3.9 3.9 0 0 0 7.5 18Z" fill="#94A3B8"/>
    </svg>`
  };

  function docBadgeSvg(body, fold, label, textFill = '#FFFFFF', fontSize = '5.4') {
    return `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5.5 2.75h8.3L19.5 8.4v12.85A1.75 1.75 0 0 1 17.75 23h-12.25A1.75 1.75 0 0 1 3.75 21.25V4.5A1.75 1.75 0 0 1 5.5 2.75Z" fill="${body}"/>
      <path d="M13.8 2.75V7.1c0 .72.58 1.3 1.3 1.3h4.4L13.8 2.75Z" fill="${fold}"/>
      <text x="11.6" y="17.8" text-anchor="middle" fill="${textFill}" font-family="Inter,system-ui,sans-serif" font-size="${fontSize}" font-weight="800" letter-spacing="-0.2">${label}</text>
    </svg>`;
  }

  const FILE_SVG = {
    folder: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2.5 6.4A2.4 2.4 0 0 1 4.9 4h4.25c.65 0 1.26.3 1.65.82l1.05 1.38h7.25A2.4 2.4 0 0 1 21.5 8.6v9.8a2.4 2.4 0 0 1-2.4 2.4H4.9a2.4 2.4 0 0 1-2.4-2.4V6.4Z" fill="#3B82F6"/>
      <rect x="4" y="7.3" width="16" height="5" rx="1" fill="#edf8ff"/>
      <path d="M2.5 9.2h19v9.2a2.4 2.4 0 0 1-2.4 2.4H4.9a2.4 2.4 0 0 1-2.4-2.4V9.2Z" fill="#60A5FA"/>
      <path d="M2.5 9.2h19" stroke="#93C5FD" stroke-width="1"/>
    </svg>`,
    pdf: docBadgeSvg('#EF4444', '#FCA5A5', 'PDF', '#FFFFFF', '5.7'),
    doc: docBadgeSvg('#2563EB', '#93C5FD', 'DOCX', '#FFFFFF', '4.7'),
    sheet: docBadgeSvg('#16A34A', '#86EFAC', 'XLSX', '#FFFFFF', '4.7'),
    slide: docBadgeSvg('#EA580C', '#FDBA74', 'PPT', '#FFFFFF', '5.6'),
    archive: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5.5 2.75h8.3L19.5 8.4v12.85A1.75 1.75 0 0 1 17.75 23h-12.25A1.75 1.75 0 0 1 3.75 21.25V4.5A1.75 1.75 0 0 1 5.5 2.75Z" fill="#7C3AED"/>
      <path d="M13.8 2.75V7.1c0 .72.58 1.3 1.3 1.3h4.4L13.8 2.75Z" fill="#C4B5FD"/>
      <rect x="9.8" y="6.2" width="2.2" height="1.6" rx=".4" fill="#EDE9FE"/>
      <rect x="11.2" y="8.4" width="2.2" height="1.6" rx=".4" fill="#EDE9FE"/>
      <rect x="9.8" y="10.6" width="2.2" height="1.6" rx=".4" fill="#EDE9FE"/>
      <rect x="9.5" y="13.4" width="4.2" height="4.8" rx="1.1" fill="#FFFFFF"/>
      <circle cx="11.6" cy="16.4" r=".85" fill="#7C3AED"/>
    </svg>`,
    image: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3.5" width="18" height="17" rx="3" fill="#0EA5E9"/>
      <circle cx="8.5" cy="9" r="1.8" fill="#FEF08A"/>
      <path d="m4.5 18 4.9-5.4 3.4 3.4 2.7-2.8L19.5 18H4.5Z" fill="#E0F2FE"/>
    </svg>`,
    video: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3.2" fill="#9333EA"/>
      <path d="M10 8.8 16.2 12 10 15.2V8.8Z" fill="#FFFFFF"/>
    </svg>`,
    audio: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="3.5" width="18" height="17" rx="3.2" fill="#EC4899"/>
      <path d="M14.5 7.5v7.1a2.1 2.1 0 1 1-1.5-2V9.2l-3.6.9v5.4a2.1 2.1 0 1 1-1.5-2V8.6l6.6-1.6Z" fill="#FFFFFF"/>
    </svg>`,
    code: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5.5 2.75h8.3L19.5 8.4v12.85A1.75 1.75 0 0 1 17.75 23h-12.25A1.75 1.75 0 0 1 3.75 21.25V4.5A1.75 1.75 0 0 1 5.5 2.75Z" fill="#334155"/>
      <path d="M13.8 2.75V7.1c0 .72.58 1.3 1.3 1.3h4.4L13.8 2.75Z" fill="#94A3B8"/>
      <path d="m9.2 13.5-2 2 2 2m5.6-4 2 2-2 2m-2-4.8-1.6 5.6" stroke="#E2E8F0" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`,
    file: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5.5 2.75h8.3L19.5 8.4v12.85A1.75 1.75 0 0 1 17.75 23h-12.25A1.75 1.75 0 0 1 3.75 21.25V4.5A1.75 1.75 0 0 1 5.5 2.75Z" fill="#E2E8F0"/>
      <path d="M13.8 2.75V7.1c0 .72.58 1.3 1.3 1.3h4.4L13.8 2.75Z" fill="#CBD5E1"/>
      <path d="M7.8 13.2h8.4M7.8 16.6h5.8" stroke="#64748B" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`
  };

  const UI_SVG = {
    ...Object.fromEntries(Object.entries({
      down: 'M5 8l5 5 5-5',
      folder: 'M2 6V4h6l2 2h8v10H2z',
      cloud: 'M5 16a4 4 0 0 1-.6-8A5.7 5.7 0 0 1 15.5 8a4 4 0 0 1-.5 8Z',
      swap: 'M2 6h15l-4-4M18 14H3l4 4',
      history: 'M2 4v5h5M2.5 8a7.7 7.7 0 1 1 1 6M10 6v5l3 1',
      settings: 'M10 2l2 .3.8 2 2.1-.3 2.3 3.6-1.4 1.7v1.5l1.4 1.7-2.3 3.6-2.1-.3-.8 2-4 .1-.8-2-2.1.3-2.3-3.6 1.4-1.7V9.3L2.8 7.6 5.1 4l2.1.3.8-2ZM13 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
    }).map(([key, path]) => [key, `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`])),
    grid: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="5.5" height="5.5" rx="1.4"/><rect x="11.5" y="3" width="5.5" height="5.5" rx="1.4"/><rect x="3" y="11.5" width="5.5" height="5.5" rx="1.4"/><rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.4"/></svg>`,
    search: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9.2" cy="9.2" r="5.7"/><path d="m13.6 13.6 3.4 3.4"/></svg>`,
    plus: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11"/></svg>`,
    upload: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13V4.5m0 0L6.8 7.7M10 4.5l3.2 3.2"/><path d="M3.8 13.3v1.6a1.6 1.6 0 0 0 1.6 1.6h9.2a1.6 1.6 0 0 0 1.6-1.6v-1.6"/></svg>`,
    folderUp: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.2A1.7 1.7 0 0 1 4.7 4.5h3.1l1.5 1.8h6a1.7 1.7 0 0 1 1.7 1.7v6.8a1.7 1.7 0 0 1-1.7 1.7H4.7A1.7 1.7 0 0 1 3 14.8V6.2Z"/><path d="M10 13.6V9.3m0 0-2 2m2-2 2 2"/></svg>`,
    folderPlus: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.2A1.7 1.7 0 0 1 4.7 4.5h3.1l1.5 1.8h6a1.7 1.7 0 0 1 1.7 1.7v6.8a1.7 1.7 0 0 1-1.7 1.7H4.7A1.7 1.7 0 0 1 3 14.8V6.2Z"/><path d="M10 9.4v4M8 11.4h4"/></svg>`,
    refresh: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 10a6 6 0 1 1-1.45-3.92"/><path d="M16 3.8v3.1h-3.1"/></svg>`,
    download: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 4.2v8.5m0 0-3.2-3.2M10 12.7l3.2-3.2"/><path d="M3.8 13.5v1.5a1.5 1.5 0 0 0 1.5 1.5h9.4a1.5 1.5 0 0 0 1.5-1.5v-1.5"/></svg>`,
    arrowLeft: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15.5 10h-11m0 0 4.2-4.2M4.5 10l4.2 4.2"/></svg>`,
    arrowRight: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 10h11m0 0-4.2-4.2M15.5 10l-4.2 4.2"/></svg>`,
    importConf: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 12.6V4.5m0 0L7.2 7.3M10 4.5l2.8 2.8"/><path d="M4 13v2a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 16 15v-2"/></svg>`,
    exportConf: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.5 4.5H5.5A1.5 1.5 0 0 0 4 6v8a1.5 1.5 0 0 0 1.5 1.5h5"/><path d="M13.2 7.2 16 10l-2.8 2.8M16 10H8.5"/></svg>`,
    more: `<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="4.5" cy="10" r="1.4"/><circle cx="10" cy="10" r="1.4"/><circle cx="15.5" cy="10" r="1.4"/></svg>`,
    close: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m5.5 5.5 9 9m0-9-9 9"/></svg>`,
    check: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.6 8.4 2.8 2.8 6-6.2"/></svg>`,
    copy: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7.5" y="7.5" width="9" height="9" rx="1.8"/><path d="M12.5 7.5V5.3a1.8 1.8 0 0 0-1.8-1.8H5.3a1.8 1.8 0 0 0-1.8 1.8v5.4a1.8 1.8 0 0 0 1.8 1.8h2.2"/></svg>`,
    external: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 4.5h4.5V9M15.2 4.8 9.2 10.8"/><path d="M14.5 11.8v2.7A1.5 1.5 0 0 1 13 16H5.5A1.5 1.5 0 0 1 4 14.5V7a1.5 1.5 0 0 1 1.5-1.5h2.7"/></svg>`,
    eye: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 10S5 5 10 5s7.8 5 7.8 5-2.8 5-7.8 5S2.2 10 2.2 10Z"/><circle cx="10" cy="10" r="2.3"/></svg>`,
    rename: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.8 3.8a1.7 1.7 0 0 1 2.4 2.4L7.4 15 4 16l1-3.4 8.8-8.8Z"/></svg>`,
    move: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H8l1.5 1.8h6A1.5 1.5 0 0 1 17 8.3v6.2a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 14.5v-8Z"/><path d="M8.5 11.5h4m0 0-1.6-1.6m1.6 1.6-1.6 1.6"/></svg>`,
    trash: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 6h11M8 6V4.5A1 1 0 0 1 9 3.5h2a1 1 0 0 1 1 1V6m-6 0 .7 9.5A1.5 1.5 0 0 0 8.2 17h3.6a1.5 1.5 0 0 0 1.5-1.5L14 6"/></svg>`,
    link: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8.5 11.5 11.5 8.5m-4.2 5.7a3 3 0 0 1 0-4.2l1.8-1.8a3 3 0 0 1 4.2 0m-1.5 6a3 3 0 0 1-4.2 0m6.3-2.1 1.8-1.8a3 3 0 0 0-4.2-4.2L9.7 7.9"/></svg>`,
    list: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true"><path d="M4 6h12M4 10h12M4 14h12"/></svg>`,
    info: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M10 9.5v4M10 6.8h.01"/></svg>`
  };

  function toNode(svgString, className = '') {
    const template = document.createElement('template');
    template.innerHTML = svgString.trim();
    const svg = template.content.firstElementChild;
    if (className) svg.setAttribute('class', className);
    return svg;
  }

  function fileKind(name, isDir) {
    if (isDir) return 'folder';
    const lower = (name || '').toLowerCase();
    if (/\.(tar\.gz|tar\.bz2|tar\.xz|zip|tgz|gz|rar|7z|tar|bz2|xz)$/.test(lower)) return 'archive';
    const ext = lower.includes('.') ? lower.slice(lower.lastIndexOf('.') + 1) : '';
    if (ext === 'pdf') return 'pdf';
    if (['doc', 'docx', 'rtf', 'odt', 'pages'].includes(ext)) return 'doc';
    if (['xls', 'xlsx', 'csv', 'ods', 'numbers'].includes(ext)) return 'sheet';
    if (['ppt', 'pptx', 'key', 'odp'].includes(ext)) return 'slide';
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'heic', 'avif'].includes(ext)) return 'image';
    if (['mp4', 'mov', 'mkv', 'webm', 'avi', 'flv', 'm4v'].includes(ext)) return 'video';
    if (['mp3', 'wav', 'flac', 'm4a', 'ogg', 'aac', 'wma'].includes(ext)) return 'audio';
    if (['js', 'ts', 'jsx', 'tsx', 'go', 'py', 'rs', 'java', 'c', 'cpp', 'h', 'html', 'css', 'scss',
         'json', 'yaml', 'yml', 'toml', 'md', 'txt', 'sh', 'bash', 'sql', 'xml', 'conf', 'ini', 'log'].includes(ext)) return 'code';
    return 'file';
  }

  window.CloudIcons = {
    provider(type, className = 'icon-provider') {
      return toNode(PROVIDER_SVG[type] || PROVIDER_SVG.unknown, className);
    },
    file(name, isDir, className = 'icon-file') {
      return toNode(FILE_SVG[fileKind(name, isDir)], className);
    },
    ui(name, className = 'icon-ui') {
      return toNode(UI_SVG[name] || UI_SVG.grid, className);
    }
  };
})();
