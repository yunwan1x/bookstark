// Draw each wire once. The rear leg of a top loop stops at the paper edge,
// while the near leg ends inside the punched hole.
const hardware = `
<svg class="binding-defs" width="0" height="0" aria-hidden="true">
  <defs>
    <radialGradient id="punch" cx=".48" cy=".72" r=".76">
      <stop stop-color="#160c06"/>
      <stop offset=".58" stop-color="#402514"/>
      <stop offset=".84" stop-color="#896545"/>
      <stop offset="1" stop-color="#b49875"/>
    </radialGradient>
    <linearGradient id="wire" x2="1" y2=".12">
      <stop stop-color="#765538"/>
      <stop offset=".15" stop-color="#dfc5a0"/>
      <stop offset=".37" stop-color="#fff8ea"/>
      <stop offset=".66" stop-color="#bba184"/>
      <stop offset=".88" stop-color="#e4d1b6"/>
      <stop offset="1" stop-color="#68472c"/>
    </linearGradient>
    <filter id="wire-shadow" x="-50%" y="-100%" width="200%" height="300%">
      <feGaussianBlur stdDeviation="1.1"/>
    </filter>
    <g id="paper-hole">
      <ellipse cy=".6" rx="3.75" ry="3.6" fill="#ffefd1" opacity=".68"/>
      <ellipse rx="3.6" ry="3.35" fill="url(#punch)"/>
    </g>
    <path id="spine-arc" d="M6 10 C6.6 6.4 37.4 6.4 38 10"/>
    <path id="top-arc" d="M14 14 C14 0 8 0 7 12 Q6 20 8 30"/>
    <g id="spine-wire">
      <path d="M6 10 Q23 19 38 10" stroke="#45240b" stroke-opacity=".35" stroke-width="3" filter="url(#wire-shadow)"/>
      <use href="#paper-hole" x="6" y="10"/>
      <use href="#paper-hole" x="38" y="10"/>
      <use href="#spine-arc" stroke="#553920" stroke-width="3.6"/>
      <use href="#spine-arc" stroke="url(#wire)" stroke-width="2.65" y="-.35"/>
      <use href="#spine-arc" stroke="#fffdf6" stroke-opacity=".8" stroke-width=".75" y="-.95"/>
    </g>
    <g id="top-wire">
      <path d="M17 14 Q15 25 8 30" stroke="#412107" stroke-opacity=".36" stroke-width="3" filter="url(#wire-shadow)"/>
      <use href="#paper-hole" x="8" y="30"/>
      <use href="#top-arc" stroke="#543821" stroke-width="3.6"/>
      <use href="#top-arc" stroke="url(#wire)" stroke-width="2.45" x="-.32"/>
      <path d="M12 5 Q4 1 7.6 27" stroke="#fff8ed" stroke-width=".85" stroke-opacity=".85" transform="translate(-.7 0)"/>
    </g>
  </defs>
</svg>`;

export const binding = `<div class="rings" aria-hidden="true">
  ${hardware}
  ${`<svg class="spine-ring" viewBox="0 0 44 20"><use href="#spine-wire"/></svg>
     <svg class="top-ring" viewBox="0 0 20 36"><use href="#top-wire"/></svg>`.repeat(12)}
</div>`;
