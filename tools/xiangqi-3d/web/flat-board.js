import { GLYPHS, fromSquare, toSquare } from './engine.js';
import { PANEL_WIDTH, PANEL_DEPTH, gridPath, displaySquare } from './coordinates.js';

export function createFlatBoard(selectSquare) {
  const arrow = document.getElementById('hint-line');
  const canvas = document.getElementById('flat-grid');
  const squares = document.getElementById('squares');
  const ctx = canvas.getContext('2d');
  canvas.width = 840;
  canvas.height = Math.round(840 * PANEL_DEPTH / PANEL_WIDTH);
  const { x, y, lines, border } = gridPath(ctx, canvas.width, canvas.height);
  arrow.width = canvas.width;
  arrow.height = canvas.height;

  function drawHint(move) {
    arrow.hidden = move < 0;
    if (arrow.hidden) return;
    const from = displaySquare(fromSquare(move), flipped);
    const to = displaySquare(toSquare(move), flipped);
    const startX = x(from % 9);
    const startY = y(Math.floor(from / 9));
    const dx = x(to % 9) - startX;
    const dy = y(Math.floor(to / 9)) - startY;
    const length = Math.hypot(dx, dy);
    const line = arrow.getContext('2d');
    line.clearRect(0, 0, arrow.width, arrow.height);
    line.save();
    line.translate(startX, startY);
    line.rotate(Math.atan2(dy, dx));
    // Keep the two glyphs visible even on one-step moves.
    const tip = length - 25;
    line.beginPath();
    line.moveTo(31, -5);
    line.lineTo(tip - 18, -5);
    line.lineTo(tip - 18, -14);
    line.lineTo(tip, 0);
    line.lineTo(tip - 18, 14);
    line.lineTo(tip - 18, 5);
    line.lineTo(31, 5);
    line.closePath();
    line.lineWidth = 3;
    line.strokeStyle = '#fff2c9';
    line.stroke();
    line.fillStyle = '#854714e0';
    line.fill();
    line.restore();
  }

  function drawGrid() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#bf915c38';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#543729';
    ctx.lineWidth = 2.2;
    ctx.stroke(border);
    ctx.lineWidth = 1.8;
    ctx.stroke(lines);
    ctx.fillStyle = '#503827';
    ctx.font = '600 40px "Xiangqi Serif", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [glyph, col] of [['楚', 1.58], ['河', 2.34], ['漢', 5.66], ['界', 6.42]]) {
      ctx.fillText(glyph, x(col), y(4.5));
    }
  }
  drawGrid();
  document.fonts.load('600 40px "Xiangqi Serif"', '楚河漢界').then(drawGrid).catch(() => {});
  let flipped = false;
  const buttons = Array.from({ length: 90 }, (_, sq) => {
    const col = sq % 9;
    const row = Math.floor(sq / 9);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'flat-square';
    button.style.left = 100 * x(col) / canvas.width + '%';
    button.style.top = 100 * y(row) / canvas.height + '%';
    button.tabIndex = sq === 85 ? 0 : -1;
    button.addEventListener('click', () => selectSquare(displaySquare(sq, flipped)));
    button.addEventListener('focus', () => {
      squares.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
      button.tabIndex = 0;
    });
    button.addEventListener('keydown', event => {
      const next = {
        ArrowLeft: col > 0 ? sq - 1 : sq,
        ArrowRight: col < 8 ? sq + 1 : sq,
        ArrowUp: row > 0 ? sq - 9 : sq,
        ArrowDown: row < 9 ? sq + 9 : sq,
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      buttons[next].focus();
    });
    squares.append(button);
    return button;
  });
  return {
    draw(frame) {
      flipped = frame.flipped;
      drawHint(frame.hint);
      for (const [display, button] of buttons.entries()) {
        const sq = displaySquare(display, flipped);
        const piece = frame.board[sq];
        const glyph = GLYPHS[piece + 7];
        const target = frame.targets.includes(sq);
        const origin = sq === fromSquare(frame.hint);
        const destination = sq === toSquare(frame.hint);
        const last = sq === fromSquare(frame.last) || sq === toSquare(frame.last);
        const isChecked = sq === frame.checked;
        const isMated = sq === frame.mated;
        button.className = ['flat-square', piece && 'piece', piece < 0 && 'black', target && 'target',
          sq === frame.selected && 'selected', (origin || destination) && 'hint', destination && 'hint-destination', last && 'last',
          isChecked && 'check', isMated && 'mated'].filter(Boolean).join(' ');
        button.textContent = glyph;
        button.setAttribute('aria-label', [
          piece ? (piece > 0 ? '红' : '黑') + glyph : '空位',
          '第' + (Math.floor(sq / 9) + 1) + '行第' + (sq % 9 + 1) + '列',
          isMated ? '已绝杀' : isChecked ? '被将军' : '',
          origin ? '建议起点' : destination ? '建议落点' : '',
          target ? '可落子' : '',
        ].filter(Boolean).join('，'));
        button.setAttribute('aria-pressed', String(sq === frame.selected));
      }
    },
  };
}
