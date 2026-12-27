use super::*;

const MATE: i32 = 30_000;
const MATE_BOUND: i32 = MATE - 128;
// A win by the opponent's perpetual check is decisive, but is not a mating line.
const LONG_CHECK: i32 = 29_000;
const INF: i32 = 32_000;
const VALUES: [i32; 8] = [0, 10_000, 125, 125, 420, 930, 445, 100];
const MAX_PLY: usize = 64;
const TABLE_SIZE: usize = 1 << 17;

#[derive(Clone, Copy, Default)]
struct Entry {
    key: u64,
    mv: Move,
    value: i16,
    depth: u8,
    bound: u8, // 1 exact, 2 lower, 3 upper
}
struct History {
    key: u64,
    checked: bool,
    quiet: usize,
}
pub(super) struct Search {
    table: Vec<Entry>,
    killers: [[Move; 2]; MAX_PLY],
    history: [[i32; 8100]; 2],
    path: Vec<History>,
    nodes: u32,
    budget: u32,
    hits: u32,
}

fn eval(p: &Position) -> i32 {
    let mut total = 0;
    for (sq, &piece) in p.board.iter().enumerate() {
        if piece == 0 {
            continue;
        }
        let side = piece.signum();
        let x = i32::from(file(sq));
        let advance = if side == 1 { 9 - rank(sq) } else { rank(sq) } as i32;
        let center = 4 - (4 - x).abs();
        let value = match piece.abs() {
            KING => 4 * (2 - advance) + 3 * center,
            ADVISOR | ELEPHANT => 5 * (advance == 1) as i32,
            HORSE => {
                let mobility = HORSE_STEPS
                    .iter()
                    .filter(|&&(dx, dy)| {
                        square(file(sq) + dx, rank(sq) + dy).is_some()
                            && p.board[index(file(sq) + dx / 2, rank(sq) + dy / 2)] == 0
                    })
                    .count() as i32;
                8 * center + 5 * (4 - (4 - advance).abs()) + 6 * mobility
            }
            ROOK => 4 * center + 5 * advance,
            CANNON => 6 * center + 4 * (4 - (4 - advance).abs()),
            PAWN => {
                2 * advance
                    + if advance > 4 {
                        33 + (advance - 5) * 9 + center * 8 - 38 * (advance == 9) as i32
                    } else {
                        center * 2
                    }
            }
            _ => 0,
        };
        total += i32::from(side) * (VALUES[piece.unsigned_abs() as usize] + value);
    }
    total * i32::from(p.side) + 9
}

fn stored_score(score: i32, ply: i32) -> i32 {
    if score >= MATE_BOUND {
        score + ply
    } else if score <= -MATE_BOUND {
        score - ply
    } else {
        score
    }
}
fn loaded_score(score: i32, ply: i32) -> i32 {
    if score >= MATE_BOUND {
        score - ply
    } else if score <= -MATE_BOUND {
        score + ply
    } else {
        score
    }
}

impl Search {
    pub(super) fn new() -> Self {
        Self {
            table: vec![Entry::default(); TABLE_SIZE],
            killers: [[0; 2]; MAX_PLY],
            history: [[0; 8100]; 2],
            path: Vec::with_capacity(576),
            nodes: 0,
            budget: 0,
            hits: 0,
        }
    }

    pub(super) fn reset(&mut self) {
        self.table.fill(Entry::default());
        self.killers.fill([0; 2]);
        self.history.fill([0; 8100]);
    }

    fn order(&self, moves: &mut [Move], p: &Position, tt: Move, ply: usize) {
        moves.sort_unstable_by_key(|&mv| {
            if mv == tt {
                return -2_000_000;
            }
            let (from, to) = endpoints(mv);
            let target = p.board[to].unsigned_abs() as usize;
            if target != 0 {
                return -100_000 - VALUES[target] * 16
                    + VALUES[p.board[from].unsigned_abs() as usize];
            }
            if mv == self.killers[ply][0] {
                return -90_000;
            }
            if mv == self.killers[ply][1] {
                return -89_000;
            }
            -self.history[side_index(p.side)][mv as usize]
        });
    }

    fn push_position(&mut self, p: &Position, capture: i8) {
        let quiet = if capture == 0 {
            self.path.last().map_or(0, |last| last.quiet + 1)
        } else {
            0
        };
        self.path.push(History {
            key: p.hash,
            checked: p.checked(p.side),
            quiet,
        });
    }

    // Match Game.verdict, including the check delivered by the move that
    // reached each position. The last move was made by the opponent.
    fn rule_score(&self, p: &mut Position, ply: usize) -> Option<i32> {
        let quiet = self.path.last().unwrap().quiet;
        let recent = &self.path[self.path.len() - quiet - 1..];
        if let Some((first, _)) = recent
            .iter()
            .enumerate()
            .rev()
            .step_by(2)
            .skip(1)
            .filter(|(_, pos)| pos.key == p.hash)
            .nth(1)
        {
            let cycle = &recent[first + 1..];
            let perpetual = |skip| {
                cycle
                    .iter()
                    .rev()
                    .skip(skip)
                    .step_by(2)
                    .all(|pos| pos.checked)
            };
            return Some(match (perpetual(1), perpetual(0)) {
                (true, false) => -LONG_CHECK,
                (false, true) => LONG_CHECK,
                _ => 0,
            });
        }
        if quiet >= QUIET_LIMIT {
            // Checkmate and stalemate take precedence on the very last ply.
            return Some(if p.legal().is_empty() {
                -MATE + ply as i32
            } else {
                0
            });
        }
        None
    }

    fn quiet(
        &mut self,
        p: &mut Position,
        mut alpha: i32,
        beta: i32,
        ply: usize,
        remaining: u8,
    ) -> i32 {
        if self.nodes >= self.budget || ply >= MAX_PLY - 1 {
            return eval(p);
        }
        self.nodes += 1;
        if let Some(score) = self.rule_score(p, ply) {
            return score;
        }
        let checked = self.path.last().unwrap().checked;
        if !checked {
            // Xiangqi counts stalemate as a loss, even at the search horizon.
            let has_move = p.pseudo(false).into_iter().any(|mv| {
                let capture = p.make(mv);
                let legal = !p.checked(-p.side);
                p.unmake(mv, capture);
                legal
            });
            if !has_move {
                return -MATE + ply as i32;
            }
            let stand = eval(p);
            if stand >= beta {
                return stand;
            }
            alpha = alpha.max(stand);
            if remaining == 0 {
                return alpha;
            }
        }
        let mut moves = p.pseudo(!checked);
        self.order(&mut moves, p, 0, ply);
        let mut found = false;
        for mv in moves {
            let capture = p.make(mv);
            if p.checked(-p.side) {
                p.unmake(mv, capture);
                continue;
            }
            found = true;
            self.push_position(p, capture);
            let score = -self.quiet(p, -beta, -alpha, ply + 1, remaining.saturating_sub(1));
            self.path.pop();
            p.unmake(mv, capture);
            if self.nodes >= self.budget {
                break;
            }
            if score >= beta {
                return score;
            }
            alpha = alpha.max(score);
        }
        if checked && !found {
            -MATE + ply as i32
        } else {
            alpha
        }
    }

    fn negamax(
        &mut self,
        p: &mut Position,
        depth: u8,
        mut alpha: i32,
        beta: i32,
        ply: usize,
    ) -> i32 {
        if depth == 0 {
            return self.quiet(p, alpha, beta, ply, 5);
        }
        if self.nodes >= self.budget || ply >= MAX_PLY - 1 {
            return eval(p);
        }
        self.nodes += 1;
        if let Some(score) = self.rule_score(p, ply) {
            return score;
        }
        let slot = p.hash as usize & (TABLE_SIZE - 1);
        let entry = self.table[slot];
        let table_move = if entry.bound != 0 && entry.key == p.hash {
            entry.mv
        } else {
            0
        };
        if table_move != 0 && entry.depth >= depth && beta == alpha + 1 {
            let value = loaded_score(i32::from(entry.value), ply as i32);
            if entry.bound == 1
                || (entry.bound == 2 && value >= beta)
                || (entry.bound == 3 && value <= alpha)
            {
                self.hits += 1;
                return value;
            }
        }
        let original_alpha = alpha;
        let mut best = -INF;
        let mut best_move = 0;
        let mut moves = p.pseudo(false);
        self.order(&mut moves, p, table_move, ply);
        for mv in moves {
            let capture = p.make(mv);
            if p.checked(-p.side) {
                p.unmake(mv, capture);
                continue;
            }
            self.push_position(p, capture);
            let mut score = if best_move == 0 {
                -self.negamax(p, depth - 1, -beta, -alpha, ply + 1)
            } else {
                -self.negamax(p, depth - 1, -alpha - 1, -alpha, ply + 1)
            };
            if best_move != 0 && score > alpha && score < beta {
                score = -self.negamax(p, depth - 1, -beta, -alpha, ply + 1);
            }
            self.path.pop();
            p.unmake(mv, capture);
            if self.nodes >= self.budget {
                return eval(p);
            }
            if score > best {
                best = score;
                best_move = mv;
            }
            alpha = alpha.max(score);
            if alpha >= beta {
                if capture == 0 {
                    let killers = &mut self.killers[ply];
                    if killers[0] != mv {
                        *killers = [mv, killers[0]];
                    }
                    let rank = &mut self.history[side_index(p.side)][mv as usize];
                    *rank = (*rank + i32::from(depth).pow(2)).min(40_000);
                }
                break;
            }
        }
        if best_move == 0 {
            return -MATE + ply as i32;
        }
        if entry.key != p.hash || entry.depth <= depth {
            self.table[slot] = Entry {
                key: p.hash,
                mv: best_move,
                value: stored_score(best, ply as i32) as i16,
                depth,
                bound: if best >= beta {
                    2
                } else if best <= original_alpha {
                    3
                } else {
                    1
                },
            };
        }
        best
    }

    pub(super) fn root(
        &mut self,
        p: &mut Position,
        depth: u8,
        budget: u32,
        prior: &[u64],
        checks: &[u8],
    ) -> [i32; 5] {
        self.nodes = 0;
        self.hits = 0;
        self.budget = budget.max(1);
        self.path.clear();
        self.path
            .extend(prior.iter().enumerate().map(|(quiet, &key)| History {
                key,
                checked: checks[quiet] != 0,
                quiet,
            }));
        self.push_position(p, 0);
        let slot = p.hash as usize & (TABLE_SIZE - 1);
        let entry = self.table[slot];
        let tt_move = if entry.key == p.hash { entry.mv } else { 0 };
        let mut legal = p.legal();
        self.order(&mut legal, p, tt_move, 0);
        if legal.is_empty() {
            return [-1, -MATE, 0, 1, 0];
        }
        if let Some(score) = self.rule_score(p, 0) {
            return [-1, score, 0, 1, 0];
        }
        let mut best_move = legal[0];
        let mut best = -INF;
        for mv in legal {
            let capture = p.make(mv);
            self.push_position(p, capture);
            let score = -self.negamax(p, depth.saturating_sub(1), -INF, -best, 1);
            self.path.pop();
            p.unmake(mv, capture);
            if self.nodes >= self.budget {
                return [
                    i32::from(best_move),
                    if best == -INF { eval(p) } else { best },
                    self.nodes as i32,
                    0,
                    self.hits as i32,
                ];
            }
            if score > best {
                best_move = mv;
                best = score;
            }
        }
        self.table[slot] = Entry {
            key: p.hash,
            mv: best_move,
            value: best as i16,
            depth,
            bound: 1,
        };
        [
            i32::from(best_move),
            best,
            self.nodes as i32,
            1,
            self.hits as i32,
        ]
    }
}
