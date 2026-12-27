import { notation, parseFen, play, toSquare } from './engine.js';

export class Game {
  constructor(engine, fen, savedMoves = []) {
    this.engine = engine;
    this.positions = [{ ...parseFen(fen), quiet: 0 }];
    this.refresh();
    for (const move of savedMoves) {
      if (this.result || !this.legal.includes(move)) break;
      this.move(move);
    }
  }

  get head() { return this.positions.at(-1); }
  get ply() { return this.positions.length - 1; }

  refresh() {
    const { board, side } = this.head;
    this.head.key = this.engine.key(board, side);
    this.head.check = this.engine.check(board, side);
    this.legal = this.engine.legal(board, side);
    this.result = this.verdict();
    this.head.mate = Boolean(this.result && (this.result.reason === '将死' || this.result.reason === '困毙'));
  }

  move(move) {
    if (this.result || !this.legal.includes(move)) return false;
    const previous = this.head;
    const captured = previous.board[toSquare(move)];
    this.positions.push({
      board: play(previous.board, move),
      side: -previous.side,
      move,
      label: notation(previous.board, move),
      captured,
      quiet: captured ? 0 : previous.quiet + 1,
    });
    this.refresh();
    return true;
  }

  rewind(ply) {
    this.positions.length = ply + 1;
    this.refresh();
  }

  get savedMoves() { return this.positions.slice(1).map(position => position.move); }

  historyBefore(ply) {
    const start = Math.max(0, ply - this.positions[ply].quiet, ply - 511);
    return this.positions.slice(start, ply);
  }

  historyKeys(ply) {
    return this.historyBefore(ply).map(position => position.key);
  }

  historyChecks(ply) {
    return this.historyBefore(ply).map(position => position.check);
  }

  verdict() {
    const { side, key, check, quiet } = this.head;
    if (this.legal.length === 0) return { winner: -side, reason: check ? '将死' : '困毙' };
    const matching = [];
    for (let ply = this.ply - quiet; ply <= this.ply; ply++) {
      if (this.positions[ply].key === key) matching.push(ply);
    }
    if (matching.length >= 3) {
      const cycle = this.positions.slice(matching.at(-3) + 1);
      const longCheck = sides => cycle.filter(position => position.side === sides).every(position => position.check);
      const red = longCheck(-1);
      const black = longCheck(1);
      if (red !== black) return { winner: red ? -1 : 1, reason: '单方长将' };
      return { winner: 0, reason: '局面三次重复' };
    }
    if (quiet >= 120) return { winner: 0, reason: '连续 60 回合无吃子' };
    return null;
  }
}
