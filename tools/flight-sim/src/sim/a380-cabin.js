// Illustrative airline fit, using six and eight seats abreast on the
// upper deck (Airbus A380 airport planning manual, section 2-5-0).
export const upperDoors=[-22.93,-4.59,13.39]
export const upperBusiness=[-25.82,-24.22,-21.33,-19.71,-18.09,-16.47,-14.85]
export const upperCoach=[...Array.from({length:19},(_,i)=>-3.08+i*.827),
  ...Array.from({length:6},(_,i)=>14.7+i*.815)]
export const upperSeats=z=>upperBusiness.includes(z)?[.348,1.82,2.362]:[.226,.681,1.819,2.31]
