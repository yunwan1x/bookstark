// Local coordinates in metres. s increases along the runway, x to pilot's right.
export const regions = {
  hk: { id: 'hk', airport: 'VHHH', runway: '07R', length: 3800, width: 60, threshold: 160, elevation: 8.23,
    lat: 22.296675, lon: 113.8994417, bearing: 70.9, magnetic: 73.9,
    zoom: 13, col: 6684, row: 3572, cols: 12, rows: 8, demScale: 4 },
  // AIP Japan RJTT AD 2.12–13. The 16R landing threshold is 480 m
  // inboard, but 34L and both take-off runs retain all 3,000 m.
  tokyo: { id: 'tokyo', airport: 'RJTT', runway: '34L', length: 3000, width: 60, threshold: 0, reverseThreshold: 2520, elevation: 5.49,
    lat: 35.53660, lon: 139.785669, bearing: 330, magnetic: 337,
    zoom: 12, col: 3636, row: 1612, cols: 4, rows: 4, demScale: 4 }
}

export const rad = Math.PI / 180

// Both stations are measured from the same physical end in the +s frame.
export function landingThreshold(r, reverse = false) {
  return reverse ? (r.reverseThreshold ?? r.length) : r.threshold
}

export function projection(r) {
  const theta = r.bearing * rad
  const cos = Math.cos(theta), sin = Math.sin(theta)
  const n = 2 ** r.zoom
  const size = 40075016.686 * Math.cos(r.lat * rad) / n
  const x0 = (r.lon + 180) / 360 * n - r.col
  const y0 = (1 - Math.asinh(Math.tan(r.lat * rad)) / Math.PI) / 2 * n - r.row
  return {
    width: size * r.cols, height: size * r.rows,
    local(u, v) {
      const e = (u * r.cols - x0) * size
      const north = (y0 - v * r.rows) * size
      return { x: e * cos - north * sin, s: e * sin + north * cos + r.threshold }
    },
    uv(x, s) {
      const along = s - r.threshold
      return [(x0 + (along * sin + x * cos) / size) / r.cols,
        (y0 - (along * cos - x * sin) / size) / r.rows]
    }
  }
}

// The overview covers the outer part of a full circuit. Derive its bounds
// from the detailed atlas to keep both layers on the same Mercator grid.
export function chartRegion(r){
  const zoom=10,ratio=2**(r.zoom-zoom)
  const col=Math.round((r.col+r.cols/2)/ratio)-2
  const row=Math.round((r.row+r.rows/2)/ratio)-2
  return {...r,zoom,col,row,cols:4,rows:4}
}
