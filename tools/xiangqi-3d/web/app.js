import { loadEngineBytes, createEngine, encode, fromSquare, INITIAL, notation, opening, toSquare } from './engine.js';
import { openEngineWorker } from './engine-worker.js';
import { Game } from './game.js';
import { createFlatBoard } from './flat-board.js';
import { createSoundEngine } from './sound.js';
import { STAGES } from './stages.js';

const $ = id => document.getElementById(id);
const modes = [...document.querySelectorAll('[data-mode]')];
const levels = [
  { name: '新手', depth: 2, budget: 12_000, timeLimit: 280 },
  { name: '进阶', depth: 4, budget: 55_000, timeLimit: 550 },
  { name: '高手', depth: 6, budget: 210_000, timeLimit: 1000 },
  { name: '专家', depth: 10, budget: 720_000, timeLimit: 2200 },
];
const guard = { depth: 10, budget: 850_000, timeLimit: 2400 };
const hintLevel = { depth: 10, budget: 720_000, timeLimit: 2200 };
const legacyKey = 'xiangqi-3d.v1';
const savePrefix = 'xiangqi-3d.v2.';
const legacy = readValue(legacyKey, {});
const readPreference = name => readValue(savePrefix + 'preference.' + name, legacy?.[name]);
const flat = createFlatBoard(selectSquare);
const savedMode = readPreference('mode');
const savedStage = readPreference('stage');
const savedLevel = readPreference('level');
let mode = ['ai', 'local', 'puzzle'].includes(savedMode) ? savedMode : 'ai';
let stageIndex = Math.max(0, STAGES.findIndex(stage => stage.id === savedStage));
let humanSide = readPreference('humanSide') === -1 ? -1 : 1;
let level = Number.isInteger(savedLevel) && levels[savedLevel] ? savedLevel : 1;
let sound = readPreference('sound') !== false;
const soundFx = createSoundEngine(sound);
let flipped = mode === 'ai' && humanSide === -1;
let engineBytes;
let engine;
let game;
let selected = -1;
let hint = -1;
let replay = null;
let job;
let worker;
let aiTimer;
let aiError = '';
let advice = null;
let renderedGame;
let renderedPly = -1;
const unsavedKeys = new Set();
let temporaryNotice = '';
let noticeTimer;
let checkBannerTimer;
let resultDismissed = false;

const initialMode = new URLSearchParams(location.search).get('mode');
if (initialMode === 'puzzle' || initialMode === 'local') {
  mode = initialMode;
  flipped = false;
}

function readValue(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    if (value !== null) return JSON.parse(value);
  } catch {}
  return fallback;
}

// The old aggregate remains read-only. Only the affected preference, game or
// stage is written, including in a hosted tab with an older launch snapshot.
const stageIds = STAGES.map(stage => stage.id);
const movesByGame = new Map();
for (const key of ['ai:1', 'ai:-1', 'local', ...stageIds]) {
  const saved = readValue(savePrefix + 'game.' + key, legacy?.games?.[key]);
  if (Array.isArray(saved)) movesByGame.set(key, saved);
}
const cleared = new Set(stageIds.filter(id =>
  readValue(savePrefix + 'cleared.' + id, Array.isArray(legacy?.cleared) && legacy.cleared.includes(id)) === true));
const sideName = side => side === 1 ? '红方' : '黑方';
const gameKey = () => mode === 'puzzle' ? STAGES[stageIndex].id : mode + (mode === 'ai' ? ':' + humanSide : '');
const humanTurn = () => mode === 'local' || game.head.side === (mode === 'puzzle' ? 1 : humanSide);

function writeValue(key, value) {
  try {
    localStorage.setItem(savePrefix + key, JSON.stringify(value));
    unsavedKeys.delete(key);
  } catch {
    unsavedKeys.add(key);
  }
}

function savePreference(name, value) {
  writeValue('preference.' + name, value);
}

function saveGame(moves = game.savedMoves) {
  const key = gameKey();
  movesByGame.set(key, moves);
  // A deliberate move, undo or reset replaces this one game's complete move
  // list. Concurrent edits to the same game are not merged into an invalid line.
  writeValue('game.' + key, moves);
}

function cancelSearch() {
  clearTimeout(aiTimer);
  aiTimer = undefined;
  if (!job) return;
  clearTimeout(job.timeout);
  job = undefined;
  worker?.terminate();
  worker = undefined;
}

function hideCheckBanner() {
  clearTimeout(checkBannerTimer);
  checkBannerTimer = undefined;
  const banner = $('check-banner');
  banner.hidden = true;
  banner.classList.remove('animate');
}

function triggerCheckBanner(checkedSide) {
  clearTimeout(checkBannerTimer);
  const banner = $('check-banner');
  const waitingForHuman = mode === 'local' || checkedSide === (mode === 'puzzle' ? 1 : humanSide);
  $('check-banner-text').textContent = sideName(checkedSide) + '被将军' + (waitingForHuman ? '，请应将' : '');
  banner.hidden = false;
  banner.classList.remove('animate');
  void banner.offsetWidth;
  banner.classList.add('animate');
  checkBannerTimer = setTimeout(() => {
    banner.hidden = true;
    banner.classList.remove('animate');
    checkBannerTimer = undefined;
  }, 1900);
}

function loadGame() {
  cancelSearch();
  clearTimeout(noticeTimer);
  hideCheckBanner();
  temporaryNotice = '';
  selected = hint = -1;
  replay = null;
  advice = null;
  aiError = '';
  resultDismissed = false;
  const fen = mode === 'puzzle' ? STAGES[stageIndex].fen : INITIAL;
  game = new Game(engine, fen, movesByGame.get(gameKey()));
  checkProgress();
  renderState();
  if (mode === 'puzzle') renderStages(true);
  queueComputer();
}

function switchMode(next) {
  if (next === mode) return;
  mode = next;
  savePreference('mode', mode);
  flipped = mode === 'ai' && humanSide === -1;
  loadGame();
}

function showStage(index) {
  if (index < 0 || index >= STAGES.length || index === stageIndex) return;
  stageIndex = index;
  savePreference('stage', STAGES[stageIndex].id);
  flipped = false;
  loadGame();
}

function puzzleOutcome() {
  if (mode !== 'puzzle') return null;
  const stage = STAGES[stageIndex];
  if (game.result) {
    if (game.result.winner === 1 || (stage.rounds && game.result.winner === 0)) return 'clear';
    return 'retry';
  }
  if (stage.rounds && game.ply >= 2 * stage.rounds) return 'clear';
  return null;
}

function checkProgress() {
  if (puzzleOutcome() !== 'clear') return;
  const id = STAGES[stageIndex].id;
  const key = 'cleared.' + id;
  if (!cleared.has(id) || unsavedKeys.has(key)) {
    cleared.add(id);
    writeValue(key, true);
  }
}

function soundOutcomeForEnd() {
  const finish = puzzleOutcome();
  if (finish) return finish === 'clear' ? 'win' : 'lose';
  if (!game.result) return null;
  if (game.result.winner === 0) return 'draw';
  if (mode === 'ai') return game.result.winner === humanSide ? 'win' : 'lose';
  return 'win';
}

function commitMove(move) {
  if (!game.move(move)) return false;
  selected = hint = -1;
  replay = null;
  aiError = '';
  temporaryNotice = '';
  resultDismissed = false;
  clearTimeout(noticeTimer);
  saveGame();
  checkProgress();

  const endOutcome = soundOutcomeForEnd();
  if (endOutcome) {
    hideCheckBanner();
    soundFx.playGameOver(endOutcome, game.head.captured);
  } else if (game.head.check) {
    soundFx.playCheck(game.head.captured);
    triggerCheckBanner(game.head.side);
  } else {
    hideCheckBanner();
    soundFx.playMove(game.head.captured);
  }

  if (mode === 'puzzle' && puzzleOutcome()) renderStages(false);
  renderState();
  queueComputer();
  return true;
}

function showNotice(message) {
  temporaryNotice = message;
  clearTimeout(noticeTimer);
  updateStatus();
  noticeTimer = setTimeout(() => {
    temporaryNotice = '';
    updateStatus();
  }, 2100);
}

function selectSquare(sq) {
  if (!game || game.result || puzzleOutcome() || !humanTurn() || replay !== null) return;
  soundFx.unlock();
  const piece = game.head.board[sq];
  const own = Math.sign(piece) === game.head.side;
  if (own) {
    selected = selected === sq ? -1 : sq;
    if (fromSquare(hint) !== sq) hint = -1;
    renderBoard();
    return;
  }
  if (selected < 0) return;
  const move = encode(selected, sq);
  if (!game.legal.includes(move)) {
    showNotice(game.head.check ? '当前正被将军，必须先应将！' : '该棋子不能走到这里，请选择标记的落点。');
    return;
  }
  cancelSearch();
  advice = null;
  commitMove(move);
}

function queueComputer() {
  if (game.result || puzzleOutcome() || humanTurn() || aiError || aiTimer || job) return;
  aiTimer = setTimeout(() => {
    aiTimer = undefined;
    if (game.result || puzzleOutcome() || humanTurn()) return;
    const book = mode === 'ai' && level >= 1 ? opening(game.savedMoves, game.legal) : null;
    if (book) {
      const move = book.moves[game.ply];
      advice = { type: 'opening', name: book.name, label: notation(game.head.board, move) };
      commitMove(move);
    } else {
      search('computer', game.ply);
    }
  }, 170);
  updateStatus();
}

function search(type, ply) {
  cancelSearch();
  const position = game.positions[ply];
  const task = { type, ply, position, game };
  job = task;
  task.timeout = setTimeout(() => { if (job === task) searchFailed(task); }, 25_000);
  aiError = '';
  advice = null;
  hint = -1;
  renderState();
  const difficulty = type === 'hint' ? hintLevel : mode === 'puzzle' ? guard : levels[level];
  const proof = type === 'hint' && mode === 'puzzle' && STAGES[stageIndex].mate
    ? 2 * STAGES[stageIndex].mate - 1 : 0;
  try {
    worker ??= openEngineWorker();
    worker.onmessage = ({ data }) => {
      if (job !== task || game !== task.game) return;
      if (data.kind === 'error') { searchFailed(task); return; }
      const stats = data.stats;
      if (!stats || !Number.isInteger(stats.move)) { searchFailed(task); return; }
      const legal = ply === game.ply ? game.legal : engine.legal(position.board, position.side);
      const label = legal.includes(stats.move) ? notation(position.board, stats.move) : '';
      advice = { type, label, stats, side: position.side };
      if (data.kind === 'progress') { updateAnalysis(); return; }
      clearTimeout(task.timeout);
      job = undefined;
      if (type === 'computer') {
        if (!label || game.ply !== ply || !commitMove(stats.move)) searchFailed(task);
      } else {
        hint = label ? stats.move : -1;
        renderState();
      }
    };
    worker.onerror = event => {
      event.preventDefault();
      if (job === task) searchFailed(task);
    };
    worker.onmessageerror = () => { if (job === task) searchFailed(task); };
    worker.postMessage({
      bytes: engineBytes, board: position.board, side: position.side,
      keys: game.historyKeys(ply), ...difficulty, proof,
    });
  } catch {
    searchFailed(task);
  }
}

function searchFailed(task) {
  clearTimeout(task.timeout);
  worker?.terminate();
  worker = undefined;
  job = undefined;
  aiError = task.type === 'computer' ? '电脑走棋失败，可点“重试走棋”或悔棋。' : '局势分析失败，可再试一次。';
  advice = null;
  renderState();
}

function undoTarget() {
  if (!game.ply || replay !== null) return game.ply;
  if (mode === 'local') return game.ply - 1;
  const side = mode === 'puzzle' ? 1 : humanSide;
  for (let i = game.ply - 1; i >= 0; i--) {
    if (game.positions[i].side === side) return i;
  }
  return game.ply;
}

function undo() {
  const target = undoTarget();
  if (target === game.ply) return;
  cancelSearch();
  hideCheckBanner();
  game.rewind(target);
  selected = hint = -1;
  advice = null;
  aiError = '';
  resultDismissed = false;
  saveGame();
  renderState();
  queueComputer();
}

function viewHistory(ply) {
  if (ply < 0 || ply > game.ply) return;
  if (job?.type === 'hint') cancelSearch();
  hideCheckBanner();
  replay = ply === game.ply ? null : ply;
  advice = null;
  selected = hint = -1;
  renderState();
}

function renderBoard() {
  const viewingPly = replay ?? game.ply;
  const position = game.positions[viewingPly];
  const targets = selected < 0 ? [] : game.legal.filter(move => fromSquare(move) === selected).map(toSquare);
  const isMatePosition = Boolean(position.mate);
  const kingSq = position.board.indexOf(position.side);
  flat.draw({
    board: position.board,
    flipped,
    selected,
    targets,
    last: position.move ?? -1,
    hint,
    checked: !isMatePosition && position.check ? kingSq : -1,
    mated: isMatePosition ? kingSq : -1,
  });
}

function renderStages(scrollToStage) {
  const list = $('stage-list');
  const scroll = list.scrollTop;
  const active = document.activeElement?.dataset.stage;
  list.replaceChildren();
  const fragment = document.createDocumentFragment();
  STAGES.forEach((stage, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'stage';
    button.dataset.stage = String(i);
    if (i === stageIndex) button.setAttribute('aria-current', 'step');
    const label = document.createElement('span');
    const book = document.createElement('small');
    book.textContent = '第 ' + String(i + 1).padStart(2, '0') + ' 关 · 《' + stage.book + '》';
    const title = document.createElement('strong');
    title.textContent = stage.name;
    label.append(book, title);
    const mark = document.createElement('span');
    mark.textContent = cleared.has(stage.id) ? '已通关' : stage.mate ? stage.mate + ' 步杀' : '守和';
    button.append(label, mark);
    fragment.append(button);
  });
  list.append(fragment);
  if (active !== undefined) list.querySelector('[data-stage="' + active + '"]')?.focus({ preventScroll: true });
  list.scrollTop = scroll;
  if (scrollToStage) {
    const item = list.querySelector('[aria-current="step"]');
    const listRect = list.getBoundingClientRect();
    const itemRect = item.getBoundingClientRect();
    if (itemRect.bottom > listRect.bottom) list.scrollTop += itemRect.bottom - listRect.bottom;
    if (itemRect.top < listRect.top) list.scrollTop += itemRect.top - listRect.top;
  }
  $('stage-progress').textContent = cleared.size + ' / ' + STAGES.length;
}

function renderMoves() {
  const container = $('moves');
  if (renderedGame !== game || renderedPly !== game.ply) {
    renderedGame = game;
    renderedPly = game.ply;
    const fragment = document.createDocumentFragment();
    if (game.ply === 0) {
      const empty = document.createElement('p');
      empty.textContent = '落子后，棋谱会记录双方着法。';
      fragment.append(empty);
    }
    for (let ply = 1; ply <= game.ply; ply += 2) {
      const row = document.createElement('div');
      row.className = 'move-row';
      const round = document.createElement('span');
      round.textContent = Math.ceil(ply / 2);
      row.append(round);
      for (const index of [ply, ply + 1]) {
        const position = game.positions[index];
        if (!position) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.ply = String(index);
        button.className = position.side === -1 ? 'red' : '';
        const mark = position.mate ? ' 杀' : position.check ? ' ＋' : '';
        button.textContent = position.label + mark;
        row.append(button);
      }
      fragment.append(row);
    }
    container.replaceChildren(fragment);
    container.scrollTop = container.scrollHeight;
  }
  container.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const focusedPly = replay ?? game.ply;
  const row = container.querySelector('[data-ply="' + focusedPly + '"]');
  if (row) row.setAttribute('aria-current', 'step');
}

function updateAnalysis() {
  const text = $('analysis-text');
  const metrics = $('analysis-stats');
  metrics.replaceChildren();
  metrics.hidden = true;
  if (!advice) {
    text.textContent = job ? (job.type === 'computer' ? '电脑正在算棋…' : '正在分析这一步…')
      : mode === 'puzzle' ? '卡关时可查看破局提示。' : '点「AI 支招」查看局势评估和候选着法。';
    return;
  }
  if (advice.type === 'opening') {
    text.textContent = advice.name + ' · ' + advice.label;
    return;
  }
  const { stats, label, side } = advice;
  const redScore = stats.score * side;
  const mate = Math.abs(stats.score) >= 29_900;
  const magnitude = Math.abs(redScore);
  const assessment = mate ? sideName(Math.sign(redScore)) + '有杀势'
    : magnitude < 12 ? '局势接近' : sideName(Math.sign(redScore)) + '优 ' + (magnitude / 100).toFixed(2);
  text.textContent = [label && (advice.type === 'computer' ? '电脑着法 ' : '参考着法 ') + label, assessment]
    .filter(Boolean).join(' · ');
  const items = stats.proven
    ? ['已验证 ' + Math.ceil(stats.depth / 2) + ' 步连将杀', Math.round(stats.ms) + ' ms']
    : ['深度 ' + stats.depth + ' 层', stats.nodes.toLocaleString('zh-CN') + ' 节点', Math.round(stats.ms) + ' ms'];
  for (const item of items) {
    const span = document.createElement('span');
    span.textContent = item;
    metrics.append(span);
  }
  metrics.hidden = false;
}

function buildResultSummary() {
  const finish = puzzleOutcome();
  const stage = STAGES[stageIndex];
  const rounds = Math.max(1, Math.ceil(game.ply / 2));

  if (finish === 'clear') {
    const hasNext = stageIndex < STAGES.length - 1;
    const reasonText = game.result
      ? game.result.winner === 1 ? '红方' + game.result.reason + '黑方，破局成功' : game.result.reason + '，守和成功'
      : '坚持 ' + stage.rounds + ' 回合不败，守和成功';
    return {
      seal: '胜',
      sealClass: '',
      title: '闯关成功 · ' + stage.name,
      detail: reasonText + '（共 ' + rounds + ' 回合）',
      primaryLabel: hasNext ? '下一关' : '重摆本关',
      primaryAction: hasNext ? 'next-stage' : 'restart',
      canUndo: false,
    };
  }
  if (finish === 'retry') {
    const reasonText = game.result.winner === -1
      ? '黑方' + game.result.reason + '红方，未能破局'
      : game.result.reason + '，本关需取胜';
    return {
      seal: '败',
      sealClass: 'black-win',
      title: '挑战失败 · ' + stage.name,
      detail: reasonText + '，可悔棋或重摆再试。',
      primaryLabel: '重摆本关',
      primaryAction: 'restart',
      canUndo: undoTarget() !== game.ply,
    };
  }
  if (!game.result) return null;

  const { winner, reason } = game.result;
  if (winner === 0) {
    return {
      seal: '和',
      sealClass: 'draw',
      title: '双方和棋',
      detail: reason + ' · 共 ' + rounds + ' 回合',
      primaryLabel: '再来一局',
      primaryAction: 'restart',
      canUndo: undoTarget() !== game.ply,
    };
  }
  const loser = -winner;
  const reasonDetail = (reason === '将死' || reason === '困毙')
    ? sideName(winner) + reason + sideName(loser)
    : reason;
  let title = sideName(winner) + '胜';
  if (mode === 'ai') {
    title = winner === humanSide
      ? (reason === '将死' ? '绝杀获胜！' : '你获胜了！')
      : (reason === '将死' ? '被将死 · 电脑胜' : '电脑获胜');
  } else if (reason === '将死') {
    title = '绝杀 · ' + sideName(winner) + '胜';
  }
  return {
    seal: reason === '将死' ? '杀' : '胜',
    sealClass: winner === -1 ? 'black-win' : '',
    title,
    detail: reasonDetail + ' · 共 ' + rounds + ' 回合',
    primaryLabel: '再来一局',
    primaryAction: 'restart',
    canUndo: undoTarget() !== game.ply,
  };
}

function renderResultOverlay() {
  const overlay = $('result-overlay');
  const summary = replay === null ? buildResultSummary() : null;
  if (!summary || resultDismissed) {
    overlay.hidden = true;
    return;
  }
  const seal = $('result-seal');
  seal.textContent = summary.seal;
  seal.className = ['result-seal', summary.sealClass].filter(Boolean).join(' ');
  $('result-title').textContent = summary.title;
  $('result-detail').textContent = summary.detail;
  const primary = $('result-primary');
  primary.textContent = summary.primaryLabel;
  primary.dataset.action = summary.primaryAction;
  $('result-undo').hidden = !summary.canUndo;
  overlay.hidden = false;
}

function updateStatus() {
  const status = $('status');
  const position = game.positions[replay ?? game.ply];
  const finish = puzzleOutcome();
  const end = Boolean(game.result || finish);
  let message;
  let stateClass = '';
  if (replay !== null) {
    message = '复盘第 ' + replay + ' 手 · ' + sideName(position.side) + '待走' + (position.check ? ' · 被将军' : '');
    if (position.check) stateClass = 'is-check';
  } else if (finish === 'clear') {
    message = '已通关 · ' + STAGES[stageIndex].name + (game.result ? '（' + game.result.reason + '）' : '');
    stateClass = 'is-result';
  } else if (finish === 'retry') {
    message = (game.result.winner ? sideName(game.result.winner) + '胜 · ' : '') + game.result.reason + ' · 这关可重摆再试';
    stateClass = 'is-result';
  } else if (game.result) {
    message = (game.result.winner ? sideName(game.result.winner) + '胜' : '和棋') + ' · ' + game.result.reason;
    stateClass = 'is-result';
  } else if (aiError) {
    message = aiError;
  } else if (!humanTurn()) {
    message = (position.check ? '将军！' : '') + sideName(position.side) + '电脑思考中…';
    if (position.check) stateClass = 'is-check';
  } else if (position.check) {
    message = '将军！' + sideName(position.side) + '被将军，请应将';
    stateClass = 'is-check';
  } else {
    message = sideName(position.side) + '走棋';
  }
  status.className = ['status', !temporaryNotice && stateClass, temporaryNotice && !end && position.check && 'is-check'].filter(Boolean).join(' ');
  status.textContent = [temporaryNotice || message, unsavedKeys.size ? '本地进度保存失败' : ''].filter(Boolean).join(' · ');
}

function renderState() {
  const puzzle = mode === 'puzzle';
  const stage = STAGES[stageIndex];
  const position = game.positions[replay ?? game.ply];
  const end = Boolean(game.result || puzzleOutcome());
  for (const button of modes) button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
  $('match-panel').hidden = puzzle;
  $('settings-panel').hidden = mode !== 'ai';
  $('puzzle-panel').hidden = !puzzle;
  $('side-select').value = humanSide;
  $('strength').value = level;
  for (const [side, color] of [[1, 'red'], [-1, 'black']]) {
    const role = mode === 'ai' ? (side === humanSide ? '你' : '电脑 AI') : '玩家';
    const card = $(color + '-player');
    const state = $(color + '-state');
    const inCheck = !end && position.side === side && position.check;
    const isWinner = Boolean(replay === null && game.result && game.result.winner === side);
    const isLoser = Boolean(replay === null && game.result && game.result.winner === -side);
    const isDraw = Boolean(replay === null && game.result && game.result.winner === 0);
    $(color + '-role').textContent = role;
    card.classList.toggle('active', !end && position.side === side);
    card.classList.toggle('in-check', inCheck);
    card.classList.toggle('winner', isWinner);
    if (isWinner) state.textContent = '胜 · ' + game.result.reason;
    else if (isLoser) state.textContent = '负';
    else if (isDraw) state.textContent = '和棋';
    else if (!end && position.side === side) state.textContent = position.check ? '被将军！' : '走棋';
    else state.textContent = '';
  }
  $('history-title').textContent = puzzle ? stage.name : '对局棋谱';
  $('round').textContent = '第 ' + (Math.floor((replay ?? game.ply) / 2) + 1) + ' 回合';
  $('objective').hidden = !puzzle;
  if (puzzle) $('objective').textContent = stage.mate
    ? '《' + stage.book + '》第 ' + stage.number + ' 局 · 执红取胜，参考连将 ' + stage.mate + ' 步'
    : '《' + stage.book + '》江湖名局 · 执红守住 ' + stage.rounds + ' 回合，或取得和棋、胜局。当前 ' + Math.floor(game.ply / 2) + ' 回合。';
  $('analysis-title').textContent = puzzle ? '破局锦囊' : 'WASM 局势分析';
  const retry = Boolean(aiError && !humanTurn() && !end && replay === null);
  $('hint').textContent = retry ? '重试走棋' : puzzle ? '看一步锦囊' : 'AI 支招';
  $('hint').disabled = !retry && Boolean(job || (replay === null && (end || !humanTurn())));
  $('undo').disabled = undoTarget() === game.ply;
  $('restart').textContent = puzzle ? '重摆本关' : '重新开局';
  $('sound').setAttribute('aria-pressed', String(sound));
  $('sound').textContent = sound ? '音效开' : '音效关';
  $('next-stage').hidden = !puzzle;
  $('next-stage').disabled = stageIndex === STAGES.length - 1 || !cleared.has(stage.id);
  $('replay-back').disabled = (replay ?? game.ply) === 0 || job?.type === 'computer';
  $('replay-live').disabled = replay === null;
  $('replay-forward').disabled = replay === null;
  renderMoves();
  renderBoard();
  renderResultOverlay();
  updateAnalysis();
  updateStatus();
}

function restartCurrentGame() {
  // An explicit empty list shadows legacy history; replay and opening a tab do not.
  saveGame([]);
  loadGame();
}

function bindControls() {
  document.addEventListener('pointerdown', () => soundFx.unlock(), { passive: true });
  document.addEventListener('keydown', event => {
    soundFx.unlock();
    if (event.key === 'Escape' && !$('result-overlay').hidden) {
      resultDismissed = true;
      renderResultOverlay();
    }
  });
  for (const button of modes) button.addEventListener('click', () => switchMode(button.dataset.mode));
  $('side-select').addEventListener('change', event => {
    humanSide = Number(event.target.value);
    savePreference('humanSide', humanSide);
    flipped = humanSide === -1;
    loadGame();
  });
  $('strength').addEventListener('change', event => {
    level = Number(event.target.value);
    cancelSearch();
    aiError = '';
    savePreference('level', level);
    renderState();
    queueComputer();
  });
  $('stage-list').addEventListener('click', event => {
    const button = event.target.closest('[data-stage]');
    if (button) showStage(Number(button.dataset.stage));
  });
  $('next-stage').addEventListener('click', () => showStage(stageIndex + 1));
  $('moves').addEventListener('click', event => {
    const button = event.target.closest('[data-ply]');
    if (button && job?.type !== 'computer' && !aiTimer) viewHistory(Number(button.dataset.ply));
  });
  $('replay-back').addEventListener('click', () => { if (!aiTimer) viewHistory((replay ?? game.ply) - 1); });
  $('replay-forward').addEventListener('click', () => viewHistory(replay + 1));
  $('replay-live').addEventListener('click', () => viewHistory(game.ply));
  $('undo').addEventListener('click', undo);
  $('flip').addEventListener('click', () => { flipped = !flipped; renderBoard(); });
  $('sound').addEventListener('click', () => {
    sound = !sound;
    soundFx.setEnabled(sound);
    if (sound) soundFx.playToggle();
    savePreference('sound', sound);
    renderState();
  });
  $('hint').addEventListener('click', () => {
    if (aiError && !humanTurn() && replay === null) {
      aiError = '';
      search('computer', game.ply);
    } else search('hint', replay ?? game.ply);
  });
  $('result-primary').addEventListener('click', event => {
    if (event.currentTarget.dataset.action === 'next-stage') showStage(stageIndex + 1);
    else restartCurrentGame();
  });
  $('result-undo').addEventListener('click', undo);
  $('result-close').addEventListener('click', () => {
    resultDismissed = true;
    renderResultOverlay();
  });
  const dialog = $('restart-dialog');
  $('restart').addEventListener('click', () => {
    if (!game.ply || game.result || puzzleOutcome()) { restartCurrentGame(); return; }
    dialog.returnValue = '';
    dialog.showModal();
    dialog.querySelector('[value="cancel"]').focus();
  });
  dialog.addEventListener('close', () => {
    if (dialog.returnValue !== 'restart') return;
    restartCurrentGame();
  });
}

async function initialize() {
  try {
    engineBytes = await loadEngineBytes();
    engine = createEngine(await WebAssembly.compile(engineBytes));
    $('engine-status').textContent = '离线 WASM';
    bindControls();
    loadGame();
    $('scene-notice').hidden = true;
    document.querySelector('main').setAttribute('aria-busy', 'false');
  } catch (error) {
    $('engine-status').textContent = '加载失败';
    $('scene-notice').textContent = '棋力引擎加载失败，请重新打开工具。';
    $('status').textContent = '棋力引擎加载失败';
    console.error(error);
  }
}
initialize();
