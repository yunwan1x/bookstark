export const CELL = 0.68;
export const PANEL_WIDTH = 8 * CELL + 0.78;
export const PANEL_DEPTH = 9 * CELL + 0.78;
export const marks = [
  [1, 2], [7, 2], [0, 3], [2, 3], [4, 3], [6, 3], [8, 3],
  [0, 6], [2, 6], [4, 6], [6, 6], [8, 6], [1, 7], [7, 7],
];

export function gridPath(ctx, width, height) {
  const stepX = CELL * width / PANEL_WIDTH;
  const stepY = CELL * height / PANEL_DEPTH;
  const x = column => width / 2 + (column - 4) * stepX;
  const y = row => height / 2 + (row - 4.5) * stepY;
  const lines = new Path2D();
  const line = (x1, y1, x2, y2) => {
    lines.moveTo(x1, y1);
    lines.lineTo(x2, y2);
  };
  for (let row = 0; row < 10; row++) line(x(0), y(row), x(8), y(row));
  for (let col = 0; col < 9; col++) {
    const outside = col === 0 || col === 8;
    line(x(col), y(0), x(col), y(outside ? 9 : 4));
    if (!outside) line(x(col), y(5), x(col), y(9));
  }
  for (const row of [0, 7]) {
    line(x(3), y(row), x(5), y(row + 2));
    line(x(5), y(row), x(3), y(row + 2));
  }
  for (const [col, row] of marks) {
    for (const sx of [-1, 1]) {
      if ((col === 0 && sx === -1) || (col === 8 && sx === 1)) continue;
      for (const sy of [-1, 1]) {
        lines.moveTo(x(col) + sx * stepX * 0.154, y(row) + sy * stepY * 0.061);
        lines.lineTo(x(col) + sx * stepX * 0.061, y(row) + sy * stepY * 0.061);
        lines.lineTo(x(col) + sx * stepX * 0.061, y(row) + sy * stepY * 0.154);
      }
    }
  }
  const border = new Path2D();
  border.rect(x(0) - 0.138 * stepX, y(0) - 0.138 * stepY, 8.276 * stepX, 9.276 * stepY);
  return { x, y, lines, border };
}

export const displaySquare = (square, flipped) => flipped ? 89 - square : square;
