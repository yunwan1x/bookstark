// Seven segments per digit. Keep a machine-readable time on the host element.
const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg'];
const positions = ['2 0', '20 2', '20 22', '2 40', '0 22', '0 2', '2 20'];
function glyph(char) {
  if (char === ':') return '<circle cx="60" cy="14" r="2"/><circle cx="60" cy="29" r="2"/>';
  return [...digits[char]]
    .map((seg) => {
      const i = seg.charCodeAt(0) - 97;
      const rotate = [1, 2, 4, 5].includes(i) ? 'translate(3 0) rotate(90)' : '';
      return (
        '<path transform="translate(' +
        positions[i] +
        ') ' +
        rotate +
        '" d="M0 1.5 1.6 0H17.4L19 1.5 17.4 3H1.6Z"/>'
      );
    })
    .join('');
}
export function mountClock(clock) {
  function tick() {
    const stamp = new Date().toTimeString().slice(0, 5);
    clock.dateTime = stamp;
    clock.setAttribute('aria-label', stamp);
    const content = [...stamp]
      .map(
        (char, i) => '<g transform="translate(' + [0, 29, 0, 68, 97][i] + ' 0)">' + glyph(char) + '</g>',
      )
      .join('');
    clock.innerHTML =
      '<svg aria-hidden="true" viewBox="0 0 120 43" fill="currentColor">' + content + '</svg>';
    setTimeout(tick, 60000 - (Date.now() % 60000));
  }
  tick();
}
