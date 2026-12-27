export const INITIAL = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w';
export const GLYPHS = ['卒', '砲', '車', '馬', '象', '士', '將', '', '帥', '仕', '相', '馬', '車', '炮', '兵'];
const SYMBOLS = 'kabnrcp';

export function parseFen(fen) {
  const [layout, turn] = fen.split(' ');
  const rows = layout.split('/');
  if (rows.length !== 10 || !['w', 'b'].includes(turn)) throw Error('棋局格式无效');
  const board = Int8Array.from(rows.flatMap(row => {
    const cells = [...row].flatMap(symbol => {
      if (/^[1-9]$/.test(symbol)) return Array(Number(symbol)).fill(0);
      const piece = SYMBOLS.indexOf(symbol.toLowerCase()) + 1;
      if (!piece) throw Error('棋子格式无效');
      return symbol === symbol.toUpperCase() ? piece : -piece;
    });
    if (cells.length !== 9) throw Error('棋盘行无效');
    return cells;
  }));
  if (board.filter(piece => piece === 1).length !== 1 || board.filter(piece => piece === -1).length !== 1) {
    throw Error('棋局必须包含双方将帅');
  }
  return { board, side: turn === 'b' ? -1 : 1 };
}

export async function loadEngineBytes() {
  const response = await fetch(new URL('./xiangqi.wasm', import.meta.url), { credentials: 'omit' });
  if (!response.ok) throw Error('棋力引擎加载失败');
  return response.arrayBuffer();
}

export function createEngine(module) {
  const wasm = new WebAssembly.Instance(module).exports;
  const board = wasm.board_ptr();
  const history = wasm.history_ptr();
  const historyChecks = wasm.history_checks_ptr();
  let historyLength = 0;
  const moves = wasm.moves_ptr();
  const result = wasm.result_ptr();
  const setBoard = position => new Int8Array(wasm.memory.buffer, board, 90).set(position);
  return {
    legal(position, side) {
      setBoard(position);
      const count = wasm.legal_moves(side);
      return Array.from(new Uint16Array(wasm.memory.buffer, moves, count));
    },
    check(position, side) {
      setBoard(position);
      return Boolean(wasm.in_check(side));
    },
    key(position, side) {
      setBoard(position);
      return wasm.position_key(side);
    },
    start(position, keys, checks = []) {
      if (keys.length > 512 || (checks.length && checks.length !== keys.length)) {
        throw Error('棋局历史无效');
      }
      wasm.reset_search();
      setBoard(position);
      historyLength = keys.length;
      new BigInt64Array(wasm.memory.buffer, history, keys.length).set(keys);
      const flags = new Uint8Array(wasm.memory.buffer, historyChecks, keys.length);
      if (checks.length) flags.set(checks);
      else flags.fill(0);
    },
    search(side, depth, budget) {
      wasm.search_depth(side, depth, budget, historyLength);
      const [move, score, nodes, complete, hits] = new Int32Array(wasm.memory.buffer, result, 5);
      return { move, score, nodes, complete: Boolean(complete), hits };
    },
    prove(side, plies, budget) {
      return wasm.prove_mate(side, plies, budget, historyLength);
    },
  };
}

export const encode = (from, to) => from * 90 + to;
export const fromSquare = move => Math.floor(move / 90);
export const toSquare = move => move % 90;

export function play(board, move) {
  const next = board.slice();
  next[toSquare(move)] = board[fromSquare(move)];
  next[fromSquare(move)] = 0;
  return next;
}

export function notation(board, move) {
  const from = fromSquare(move);
  const to = toSquare(move);
  const piece = board[from];
  const red = piece > 0;
  const numbers = red ? '零一二三四五六七八九' : '０１２３４５６７８９';
  const column = sq => numbers[red ? 9 - sq % 9 : 1 + sq % 9];
  const name = GLYPHS[piece + 7];
  const others = [...board.keys()].filter(sq => board[sq] === piece && sq % 9 === from % 9);
  if (!red) others.reverse();
  const rank = others.indexOf(from);
  const digit = others.length <= 3 ? '前中后'[rank === 0 ? 0 : rank === others.length - 1 ? 2 : 1] : numbers[rank + 1];
  let start = others.length === 1 ? name + column(from) : digit + name;
  if (Math.abs(piece) === 7 && others.length > 1) {
    // Two files of stacked pawns need the file as well as the front/back rank.
    const counts = Array(9).fill(0);
    board.forEach((value, sq) => { if (value === piece) counts[sq % 9]++; });
    if (counts.filter(count => count > 1).length > 1) start = digit + column(from);
  }
  const advance = (Math.floor(from / 9) - Math.floor(to / 9)) * Math.sign(piece);
  if (!advance) return start + '平' + column(to);
  const suffix = [2, 3, 4].includes(Math.abs(piece)) ? column(to) : numbers[Math.abs(advance)];
  return start + (advance > 0 ? '进' : '退') + suffix;
}

const squareFromIccs = text => (9 - Number(text[1])) * 9 + text.charCodeAt(0) - 97;
const BOOK = [
  ['中炮对屏风马', 'h2e2 h9g7 h0g2 b9c7 a0a1 a9b9'],
  ['中炮对顺炮', 'h2e2 h7e7 h0g2 h9g7 a0a1 i9h9'],
  ['仙人指路对卒底炮', 'c3c4 b7c7 h0g2 b9a7'],
  ['飞相对过宫炮', 'c0e2 h7d7 b0c2'],
].map(([name, line]) => ({
  name,
  moves: line.split(' ').map(move => encode(squareFromIccs(move.slice(0, 2)), squareFromIccs(move.slice(2)))),
}));

export function opening(moves, legal) {
  const candidates = BOOK.filter(line => legal.includes(line.moves[moves.length])
    && moves.every((move, index) => move === line.moves[index]));
  return candidates[Math.floor(Math.random() * candidates.length)];
}
