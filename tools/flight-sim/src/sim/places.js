// Approximate centres for the observation camera, never flight waypoints.
// Preserve order. Each entry occupies one square of the offline atlas.
export const places=[
  ['北京',39.91,116.39],['上海',31.235,121.49],['香港',22.307,114.158],
  ['东京',35.68,139.766],['新加坡',1.301,103.84],['悉尼',-33.86,151.211],
  ['伦敦',51.509,-.125],['巴黎',48.858,2.338],['纽约',40.729,-73.99]
].map(([name,lat,lon])=>({name,lat,lon}))
