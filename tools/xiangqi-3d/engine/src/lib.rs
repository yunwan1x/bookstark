mod search;

use std::cell::RefCell;

const KING: i8 = 1;
const ADVISOR: i8 = 2;
const ELEPHANT: i8 = 3;
const HORSE: i8 = 4;
const ROOK: i8 = 5;
const CANNON: i8 = 6;
const PAWN: i8 = 7;
const QUIET_LIMIT: usize = 120;
const ORTHOGONAL: [(i8, i8); 4] = [(1, 0), (-1, 0), (0, 1), (0, -1)];
const DIAGONAL: [(i8, i8); 4] = [(1, 1), (-1, 1), (1, -1), (-1, -1)];
const HORSE_STEPS: [(i8, i8); 8] = [
    (1, 2),
    (-1, 2),
    (1, -2),
    (-1, -2),
    (2, 1),
    (2, -1),
    (-2, 1),
    (-2, -1),
];
type Move = u16;
type Board = [i8; 90];

fn file(square: usize) -> i8 {
    (square % 9) as i8
}
fn rank(square: usize) -> i8 {
    (square / 9) as i8
}
fn square(x: i8, y: i8) -> Option<usize> {
    if (0..9).contains(&x) && (0..10).contains(&y) {
        Some(y as usize * 9 + x as usize)
    } else {
        None
    }
}
fn index(x: i8, y: i8) -> usize {
    y as usize * 9 + x as usize
}
fn crossed(side: i8, y: i8) -> bool {
    if side == 1 {
        y <= 4
    } else {
        y >= 5
    }
}
fn palace(side: i8, x: i8, y: i8) -> bool {
    (3..=5).contains(&x) && if side == 1 { y >= 7 } else { y <= 2 }
}
fn encode(from: usize, to: usize) -> Move {
    (from * 90 + to) as Move
}
fn endpoints(mv: Move) -> (usize, usize) {
    (mv as usize / 90, mv as usize % 90)
}

const fn mix(mut n: u64) -> u64 {
    n = (n ^ (n >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
    n = (n ^ (n >> 27)).wrapping_mul(0x94d049bb133111eb);
    n ^ (n >> 31)
}
const fn keys() -> [[u64; 15]; 90] {
    let mut keys = [[0; 15]; 90];
    let mut s = 0;
    while s < 90 {
        let mut p = 0;
        while p < 15 {
            keys[s][p] = mix(0x9e3779b97f4a7c15_u64.wrapping_mul((s * 15 + p + 1) as u64));
            p += 1;
        }
        s += 1;
    }
    keys
}
static PIECE_KEYS: [[u64; 15]; 90] = keys();
const TURN_KEY: u64 = mix(0x8dc91a5fbbc7);

#[derive(Clone)]
struct Position {
    board: Board,
    kings: [usize; 2],
    hash: u64,
    side: i8,
}
fn side_index(side: i8) -> usize {
    usize::from(side == -1)
}

impl Position {
    fn new(board: Board, side: i8) -> Self {
        let mut kings = [90; 2];
        let mut hash = if side == -1 { TURN_KEY } else { 0 };
        for (sq, &piece) in board.iter().enumerate() {
            if piece == 0 {
                continue;
            }
            if piece.abs() == KING {
                kings[side_index(piece)] = sq;
            }
            hash ^= PIECE_KEYS[sq][(piece + 7) as usize];
        }
        Self {
            board,
            kings,
            hash,
            side,
        }
    }

    fn make(&mut self, mv: Move) -> i8 {
        let (from, to) = endpoints(mv);
        let piece = self.board[from];
        let capture = self.board[to];
        self.board[from] = 0;
        self.board[to] = piece;
        if piece.abs() == KING {
            self.kings[side_index(self.side)] = to;
        }
        self.hash ^= TURN_KEY
            ^ PIECE_KEYS[from][(piece + 7) as usize]
            ^ PIECE_KEYS[to][(piece + 7) as usize];
        if capture != 0 {
            self.hash ^= PIECE_KEYS[to][(capture + 7) as usize];
        }
        self.side = -self.side;
        capture
    }

    fn unmake(&mut self, mv: Move, capture: i8) {
        let (from, to) = endpoints(mv);
        let piece = self.board[to];
        self.side = -self.side;
        self.board[from] = piece;
        self.board[to] = capture;
        if piece.abs() == KING {
            self.kings[side_index(self.side)] = from;
        }
        self.hash ^= TURN_KEY
            ^ PIECE_KEYS[from][(piece + 7) as usize]
            ^ PIECE_KEYS[to][(piece + 7) as usize];
        if capture != 0 {
            self.hash ^= PIECE_KEYS[to][(capture + 7) as usize];
        }
    }

    fn checked(&self, side: i8) -> bool {
        let king = self.kings[side_index(side)];
        if king == 90 {
            return true;
        }
        let (x, y) = (file(king), rank(king));

        for (dx, dy) in ORTHOGONAL {
            let (mut xx, mut yy) = (x + dx, y + dy);
            let mut screen = false;
            while let Some(to) = square(xx, yy) {
                let piece = self.board[to] * -side;
                if piece != 0 {
                    if screen {
                        if piece == CANNON {
                            return true;
                        }
                        break;
                    }
                    if piece == ROOK || (piece == KING && dx == 0) {
                        return true;
                    }
                    screen = true;
                }
                xx += dx;
                yy += dy;
            }
        }
        if square(x, y - side).is_some_and(|s| self.board[s] == -side * PAWN) {
            return true;
        }
        if crossed(-side, y)
            && [-1, 1]
                .into_iter()
                .any(|dx| square(x + dx, y).is_some_and(|s| self.board[s] == -side * PAWN))
        {
            return true;
        }
        for (dx, dy) in HORSE_STEPS {
            if let Some(from) = square(x - dx, y - dy) {
                let leg = index(file(from) + dx / 2, rank(from) + dy / 2);
                if self.board[from] == -side * HORSE && self.board[leg] == 0 {
                    return true;
                }
            }
        }
        false
    }

    fn pseudo(&self, captures_only: bool) -> Vec<Move> {
        let mut list = Vec::with_capacity(64);
        for (from, &piece) in self.board.iter().enumerate() {
            if piece * self.side <= 0 {
                continue;
            }
            let (x, y) = (file(from), rank(from));
            let mut add = |nx, ny| {
                if let Some(to) = square(nx, ny) {
                    let target = self.board[to];
                    if target.abs() != KING
                        && target * self.side <= 0
                        && (!captures_only || target != 0)
                    {
                        list.push(encode(from, to));
                    }
                }
            };
            match piece.abs() {
                KING => {
                    for (dx, dy) in ORTHOGONAL {
                        if palace(self.side, x + dx, y + dy) {
                            add(x + dx, y + dy);
                        }
                    }
                }
                ADVISOR => {
                    for (dx, dy) in DIAGONAL {
                        if palace(self.side, x + dx, y + dy) {
                            add(x + dx, y + dy);
                        }
                    }
                }
                ELEPHANT => {
                    for (dx, dy) in DIAGONAL {
                        let (nx, ny) = (x + 2 * dx, y + 2 * dy);
                        if square(nx, ny).is_some()
                            && !crossed(self.side, ny)
                            && self.board[index(x + dx, y + dy)] == 0
                        {
                            add(nx, ny);
                        }
                    }
                }
                HORSE => {
                    for (dx, dy) in HORSE_STEPS {
                        if square(x + dx / 2, y + dy / 2).is_some_and(|leg| self.board[leg] == 0) {
                            add(x + dx, y + dy);
                        }
                    }
                }
                ROOK | CANNON => {
                    let cannon = piece.abs() == CANNON;
                    for (dx, dy) in ORTHOGONAL {
                        let (mut nx, mut ny) = (x + dx, y + dy);
                        let mut screen = false;
                        while let Some(to) = square(nx, ny) {
                            let target = self.board[to];
                            if target == 0 {
                                if !screen {
                                    add(nx, ny);
                                }
                            } else {
                                if !cannon || screen {
                                    add(nx, ny);
                                    break;
                                }
                                screen = true;
                            }
                            nx += dx;
                            ny += dy;
                        }
                    }
                }
                PAWN => {
                    add(x, y - self.side);
                    if crossed(self.side, y) {
                        add(x - 1, y);
                        add(x + 1, y);
                    }
                }
                _ => unreachable!(),
            }
        }
        list
    }

    fn legal(&mut self) -> Vec<Move> {
        self.pseudo(false)
            .into_iter()
            .filter(|&mv| {
                let capture = self.make(mv);
                let legal = !self.checked(-self.side);
                self.unmake(mv, capture);
                legal
            })
            .collect()
    }
}

struct Io {
    board: Board,
    moves: [Move; 256],
    result: [i32; 5],
    history: [u64; 512],
    checks: [u8; 512],
    search: search::Search,
}
thread_local! {
    static IO: RefCell<Io> = RefCell::new(Io {
        board: [0; 90], moves: [0; 256], result: [0; 5], history: [0; 512], checks: [0; 512],
        search: search::Search::new(),
    });
}
#[no_mangle]
pub extern "C" fn board_ptr() -> *const i8 {
    IO.with_borrow(|io| io.board.as_ptr())
}
#[no_mangle]
pub extern "C" fn moves_ptr() -> *const Move {
    IO.with_borrow(|io| io.moves.as_ptr())
}
#[no_mangle]
pub extern "C" fn result_ptr() -> *const i32 {
    IO.with_borrow(|io| io.result.as_ptr())
}
#[no_mangle]
pub extern "C" fn history_ptr() -> *const u64 {
    IO.with_borrow(|io| io.history.as_ptr())
}
#[no_mangle]
pub extern "C" fn history_checks_ptr() -> *const u8 {
    IO.with_borrow(|io| io.checks.as_ptr())
}
#[no_mangle]
pub extern "C" fn position_key(side: i8) -> u64 {
    IO.with_borrow(|io| Position::new(io.board, side).hash)
}
#[no_mangle]
pub extern "C" fn in_check(side: i8) -> bool {
    IO.with_borrow(|io| Position::new(io.board, side).checked(side))
}
#[no_mangle]
pub extern "C" fn legal_moves(side: i8) -> usize {
    IO.with_borrow_mut(|io| {
        let legal = Position::new(io.board, side).legal();
        io.moves[..legal.len()].copy_from_slice(&legal);
        legal.len()
    })
}
#[no_mangle]
pub extern "C" fn reset_search() {
    IO.with_borrow_mut(|io| io.search.reset());
}
#[no_mangle]
pub extern "C" fn search_depth(side: i8, depth: u8, budget: u32, history_len: usize) {
    IO.with_borrow_mut(|io| {
        let mut position = Position::new(io.board, side);
        let result = io.search.root(
            &mut position,
            depth.min(16),
            budget,
            &io.history[..history_len.min(512)],
            &io.checks[..history_len.min(512)],
        );
        io.result = result;
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn position(fen: &str) -> Position {
        let mut board = [0; 90];
        let mut at = 0;
        for ch in fen.chars().take_while(|&ch| ch != ' ') {
            match ch {
                '/' => (),
                '1'..='9' => at += ch.to_digit(10).unwrap() as usize,
                _ => {
                    let piece = "kabnrcp".find(ch.to_ascii_lowercase()).unwrap() as i8 + 1;
                    board[at] = if ch.is_ascii_uppercase() {
                        piece
                    } else {
                        -piece
                    };
                    at += 1;
                }
            }
        }
        Position::new(board, 1)
    }

    fn perft(p: &mut Position, depth: u8) -> u64 {
        if depth == 0 {
            return 1;
        }
        let mut nodes = 0;
        for mv in p.legal() {
            let capture = p.make(mv);
            nodes += perft(p, depth - 1);
            p.unmake(mv, capture);
        }
        nodes
    }

    #[test]
    fn initial_perft_and_reversibility() {
        let mut p = position("rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR");
        let initial = p.clone();
        assert_eq!(perft(&mut p, 1), 44);
        assert_eq!(perft(&mut p, 2), 1920);
        assert_eq!(perft(&mut p, 3), 79666);
        assert_eq!(p.board, initial.board);
        assert_eq!(p.kings, initial.kings);
        assert_eq!(p.hash, initial.hash);
    }

    #[test]
    fn cannot_expose_facing_generals() {
        let mut p = position("4k4/9/9/9/9/4R4/9/9/9/4K4");
        assert!(!p.legal().contains(&encode(49, 48)));
        assert!(p.legal().contains(&encode(49, 40)));
    }

    #[test]
    fn cannon_and_horse_blocking() {
        let mut p = position("4k4/9/9/9/4p4/9/9/1C1N5/3P5/4K4");
        p.board[65] = -PAWN;
        assert!(p.legal().contains(&encode(64, 70)) == false);
        p.board[65] = 0;
        p.board[70] = -ROOK;
        assert!(p.legal().contains(&encode(64, 70)));
        assert!(!p.legal().contains(&encode(66, 85)));
    }

    #[test]
    fn stalemate_is_a_loss() {
        let mut p = position("4k4/9/9/9/4p4/9/9/9/3r1r3/4K4");
        assert!(!p.checked(1));
        assert!(p.legal().is_empty());
    }

    #[test]
    fn checkmate_is_detected_with_check_and_no_legal_moves() {
        // Double-rook ladder checkmate: Black king at (4,0) checked by rook at (0,0) and cut off by rook at (1,1).
        let mut p = position("R3k4/1R7/9/9/9/9/9/9/9/3K5");
        p.side = -1;
        assert!(p.checked(-1));
        assert!(p.legal().is_empty());
    }
}

fn checked_mate(
    p: &mut Position,
    attacker: i8,
    remaining: u8,
    quiet: usize,
    path: &mut Vec<u64>,
    budget: &mut u32,
) -> bool {
    if *budget == 0
        || path
            .iter()
            .rev()
            .filter(|&&key| key == p.hash)
            .nth(1)
            .is_some()
    {
        return false;
    }
    *budget -= 1;
    let legal = p.legal();
    if legal.is_empty() {
        return p.side != attacker;
    }
    if remaining == 0 || quiet >= QUIET_LIMIT {
        return false;
    }
    let attack = p.side == attacker;
    path.push(p.hash);
    let solved = if attack {
        legal.into_iter().any(|mv| {
            let capture = p.make(mv);
            let next_quiet = if capture == 0 { quiet + 1 } else { 0 };
            let wins = (remaining == 1 || p.checked(p.side))
                && checked_mate(p, attacker, remaining - 1, next_quiet, path, budget);
            p.unmake(mv, capture);
            wins
        })
    } else {
        legal.into_iter().all(|mv| {
            let capture = p.make(mv);
            let next_quiet = if capture == 0 { quiet + 1 } else { 0 };
            let loses = checked_mate(p, attacker, remaining - 1, next_quiet, path, budget);
            p.unmake(mv, capture);
            loses
        })
    };
    path.pop();
    solved
}

/// Proves a forcing mate using checks (and stalemate on the last ply).
#[no_mangle]
pub extern "C" fn prove_mate(side: i8, plies: u8, mut budget: u32, history_len: usize) -> i32 {
    IO.with_borrow(|io| {
        let mut pos = Position::new(io.board, side);
        let quiet = history_len.min(io.history.len());
        let mut path = io.history[..quiet].to_vec();
        path.push(pos.hash);
        for mv in pos.legal() {
            let capture = pos.make(mv);
            let won = (plies == 1 || pos.checked(pos.side))
                && checked_mate(
                    &mut pos,
                    side,
                    plies.saturating_sub(1).min(14),
                    if capture == 0 { quiet + 1 } else { 0 },
                    &mut path,
                    &mut budget,
                );
            pos.unmake(mv, capture);
            if won {
                return i32::from(mv);
            }
            if budget == 0 {
                break;
            }
        }
        -1
    })
}
