// Hechai 1972's existing round warehouse/water court; photo-informed only.
// https://www.ourchinastory.com/images/content/travel-leisure/2026/07/OurChinaStory-Travel-Hefei-Prison-Hechai1972_x1.jpg
// https://p6.itc.cn/images01/20231227/c51050f46b0644e495534970454f2db6.jpeg
// Both show the stone sill under the lower row. The dated entrance view also
// shows a flat canopy, but the current game windows are too close to the door
// to reproduce that projection without obscuring the old glazing. Retain
// the original entry/window arrangement; no new canopy, shop sign, vents,
// doorway, roof alteration, or passage is inferred in this stage.
const stone=0xa09d94;
export function hechaiRoundTrim(door,centre){
  const heading=Math.atan2(door[0]-centre[0],door[1]-centre[1]);
  // Leave the original full door-frame width unobstructed, including the
  // slightly offset centre of the existing circular model.
  const halfGap=Math.asin(1.17/7.787);
  return {profile:[[7.787,2.665],[7.84,2.665],[7.895,2.70],[7.895,2.77],[7.86,2.786],[7.787,2.786]],
    from:heading+halfGap,length:Math.PI*2-2*halfGap,color:stone};
}
