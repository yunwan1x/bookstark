const icons={
  hideUI:'M3 9V4h5M16 4h5v5M3 15v5h5M21 15v5h-5',
  showUI:'M3 8h5V3M16 3v5h5M3 16h5v5M16 21v-5h5',
  seat:'M5 3c1-1 3-1 3 1l1 3-4 1-1-3q0-1 1-2zm1 7 3-1 2 6 7-1c3 0 4 3 1 4H10q-2 0-2.5-2L6 10zm3 11h11',
  more:'M4 12h.5m7.25 0h.5m7.25 0h.5M4 11.5h.5v1H4zM11.75 11.5h.5v1h-.5zM19.5 11.5h.5v1h-.5z',
  ruler:'M3 16L16 3l5 5L8 21zM6 13l2.5 2.5M9 10l1.6 1.6M12 7l2.5 2.5M15 4l1.6 1.6',
  free:'M8 12h8M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  height:'M5 3h14M5 21h14M12 6v12M9 9l3-3 3 3m-6 6 3 3 3-3',
  gap:'M2 5v14M22 5v14M5 12h14m-4-4 4 4-4 4M9 8l-4 4 4 4',
  poly:'M3 18 10 5l5 11 6-8M5 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0M23 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  eye:'M2 12Q12-3 22 12 12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  hide:'M3 3l18 18M2 12q3-4 5-5m4-2q6-1 11 7l-3 4M4 14q5 7 12 4',
  undo:'M9 4l-6 6 6 6M3 10h12a6 6 0 0 1 0 12',
  home:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  down:'M6 9l6 6 6-6',
  reset:'M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6',
  tune:'M3 6h5m4 0h9M3 12h12m4 0h2M3 18h2m4 0h12M8 4v4m9 2v4M7 16v4',
  play:'M6 4l13 8-13 8z',pause:'M8 5v14M16 5v14',
  film:'M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM8 5v14M16 5v14M4 10h4m8 0h4m-16 4h4m8 0h4',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2M12 17v.1',
  wheel:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M10 22q0-10-8-10M14 22q0-10 8-10M2 10q10-2 20 0M12 12v1',
  left:'M20 12H4m7-7-7 7 7 7',right:'M4 12h16m-7-7 7 7-7 7',close:'M6 6l12 12M18 6 6 18'
}
export const svg=key=>'<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[key]+'"/></svg>'
