// 육각 보석 머지 — 순수 게임 로직(화면과 무관). 규칙의 정본은 PRD.md "게임 규칙".

// 벌집 보드: 가로 COLS칸 × 세로 ROWS줄, 한 줄씩 반 칸 어긋난다(63칸).
// 가로를 7칸으로 묶어 둔 이유는 폰 폭(360px)에서 한 칸이 터치 타깃 44px 이상이 되게 하려는 것이다.
// 칸을 더 늘리려면 ROWS를 키운다(COLS를 키우면 한 칸이 44px보다 작아진다).
export const COLS = 7;
export const ROWS = 9;
export const MAX_TIER = 7;
export const MERGE_SIZE = 5;
export const INITIAL_GEMS = 12;

export type Cell = { q: number; r: number };
// 칸마다 보석 등급(1~7), 빈 칸은 0
export type Board = number[];
export type Rng = () => number;

const DIRS: Cell[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

// 육각 격자 좌표(q, r). 홀수 줄을 반 칸 밀어 직사각형 벌집을 만든다.
export const CELLS: Cell[] = [];
for (let r = 0; r < ROWS; r++) {
  for (let col = 0; col < COLS; col++) {
    CELLS.push({ q: col - (r - (r & 1)) / 2, r });
  }
}

const INDEX = new Map(CELLS.map((c, i) => [`${c.q},${c.r}`, i]));

export const NEIGHBORS: number[][] = CELLS.map((c) =>
  DIRS.flatMap((d) => {
    const n = INDEX.get(`${c.q + d.q},${c.r + d.r}`);
    return n === undefined ? [] : [n];
  }),
);

// ---- 난이도 곡선 ----
// 스테이지가 오를수록 (1) 새 보석이 늘고 (2) 새 보석의 등급 종류가 늘어 같은 등급 5개를 모으기 어려워진다.
// 시뮬레이션(합성 수를 찾아 두는 봇 / 아무 수나 두는 봇)으로 맞춘 값이다.
//   스테이지:        1     2     3     4     5     6     8     10
//   합성 찾는 봇:   100%  100%  100%  100%  100%   98%   73%   55%  (클리어율)
//   아무 수나 두는 봇: 100%   31%   21%    0%    -     -     -     -
// 숫자를 바꾸면 이 표도 다시 재 본다.

export function stageTarget(stage: number): number {
  return 500 * stage;
}

// 스테이지 1은 3개, 이후 두 스테이지마다 1개씩 늘어 최대 6개
export function spawnCount(stage: number): number {
  return Math.min(6, 3 + Math.floor(stage / 2));
}

// 새 보석으로 나올 수 있는 등급의 종류(1단계부터 몇 단계까지). 종류가 많을수록
// 같은 등급 5개를 모으기 어려워진다.
export function tierCount(stage: number): number {
  return Math.min(6, 2 + Math.floor(stage / 2));
}

// 나올 수 있는 등급 중 균등하게 하나
export function randomTier(stage: number, rng: Rng = Math.random): number {
  return 1 + Math.floor(rng() * tierCount(stage));
}

function shuffled(list: number[], rng: Rng): number[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function emptyCells(board: Board): number[] {
  const out: number[] = [];
  board.forEach((t, i) => {
    if (t === 0) out.push(i);
  });
  return out;
}

export function gemCount(board: Board): number {
  return board.filter((t) => t > 0).length;
}

// 새 보석을 count개 놓는다. 놓는 순간 같은 등급 5개가 맞붙게 되는 칸은 피한다
// (합성은 항상 플레이어가 옮긴 보석으로만 일어난다). 굴린 등급을 놓을 칸이 없으면 다른 등급(1~3)을 쓴다.
function spawn(board: Board, count: number, stage: number, rng: Rng): number[] {
  const placed: number[] = [];
  for (let n = 0; n < count; n++) {
    const empties = shuffled(emptyCells(board), rng);
    if (empties.length === 0) break;
    const rolled = randomTier(stage, rng);
    let done = false;
    const others = Array.from({ length: tierCount(stage) }, (_, k) => k + 1).filter((t) => t !== rolled);
    for (const tier of [rolled, ...others]) {
      const cell = empties.find((c) => {
        board[c] = tier;
        const size = cluster(board, c).length;
        board[c] = 0;
        return size < MERGE_SIZE;
      });
      if (cell !== undefined) {
        board[cell] = tier;
        placed.push(cell);
        done = true;
        break;
      }
    }
    // 모든 칸·등급이 5개를 만들 때만 닿는다(빈 칸이 거의 없는 보드). 그대로 놓는다.
    if (!done) {
      board[empties[0]] = rolled;
      placed.push(empties[0]);
    }
  }
  return placed;
}

export function newBoard(stage = 1, rng: Rng = Math.random): Board {
  const board: Board = CELLS.map(() => 0);
  spawn(board, INITIAL_GEMS, stage, rng);
  return board;
}

// from의 보석이 빈 칸만 지나 닿을 수 있는 빈 칸들
export function reachable(board: Board, from: number): Set<number> {
  const seen = new Set<number>();
  const queue = [from];
  while (queue.length > 0) {
    const cur = queue.shift() as number;
    for (const n of NEIGHBORS[cur]) {
      if (board[n] === 0 && !seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}

// from에서 to까지 빈 칸만 지나는 최단 경로(from과 to 포함). 닿을 수 없으면 null.
export function findPath(board: Board, from: number, to: number): number[] | null {
  const parent = new Map<number, number>([[from, from]]);
  const queue = [from];
  while (queue.length > 0) {
    const cur = queue.shift() as number;
    if (cur === to) break;
    for (const n of NEIGHBORS[cur]) {
      if (board[n] === 0 && !parent.has(n)) {
        parent.set(n, cur);
        queue.push(n);
      }
    }
  }
  if (!parent.has(to)) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(parent.get(path[0]) as number);
  return path;
}

// start와 같은 등급으로 맞닿은 덩어리
function cluster(board: Board, start: number): number[] {
  const tier = board[start];
  const seen = new Set<number>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const cur = queue.shift() as number;
    for (const n of NEIGHBORS[cur]) {
      if (board[n] === tier && !seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return [...seen];
}

// 빈 칸과 맞닿은 보석이 하나라도 있어야 움직일 수 있다
export function canAnyMove(board: Board): boolean {
  return board.some((t, i) => t > 0 && NEIGHBORS[i].some((n) => board[n] === 0));
}

// 합성 한 번(연쇄면 여러 번)의 기록. 화면이 단계별로 연출하는 데 쓴다.
export type MergeStep = {
  cells: number[]; // 합쳐진 덩어리(도착 칸 포함)
  tier: number; // 합치기 전 등급
  newTier: number; // 합친 뒤 등급(최고 등급이 사라지면 0)
  gained: number;
  boardAfter: Board; // 이 단계가 끝난 보드
};

export type MoveResult = {
  board: Board;
  afterMove: Board; // 옮기기만 하고 합성하기 전 보드
  steps: MergeStep[];
  merged: boolean;
  chain: number; // 합쳐진 횟수(연쇄 포함)
  gained: number;
  spawned: number[];
  gameOver: boolean;
};

// from의 보석을 to로 옮기고 합성·생성·게임 오버까지 처리한다. 닿지 못하는 칸이면 null.
export function applyMove(
  board: Board,
  from: number,
  to: number,
  stage: number,
  rng: Rng = Math.random,
): MoveResult | null {
  if (board[from] === 0 || board[to] !== 0 || !reachable(board, from).has(to)) return null;

  const next = [...board];
  next[to] = next[from];
  next[from] = 0;

  const afterMove = [...next];
  const steps: MergeStep[] = [];
  let chain = 0;
  let gained = 0;
  for (;;) {
    const tier = next[to];
    const group = cluster(next, to);
    if (group.length < MERGE_SIZE) break;
    for (const i of group) next[i] = 0;
    const sizeBonus = 1 + (group.length - MERGE_SIZE) * 0.5;
    const combo = 1 + 0.5 * chain;
    chain++;
    let stepGain: number;
    if (tier < MAX_TIER) {
      next[to] = tier + 1;
      stepGain = Math.round((tier + 1) * 50 * sizeBonus * combo);
    } else {
      // 최고 등급은 사라지고 큰 보너스
      stepGain = Math.round(1000 * sizeBonus * combo);
    }
    gained += stepGain;
    steps.push({
      cells: group,
      tier,
      newTier: tier < MAX_TIER ? tier + 1 : 0,
      gained: stepGain,
      boardAfter: [...next],
    });
    if (tier >= MAX_TIER) break;
  }

  const merged = chain > 0;
  // 합성한 턴에는 새 보석이 생기지 않는다
  const spawned = merged ? [] : spawn(next, spawnCount(stage), stage, rng);
  const gameOver = emptyCells(next).length === 0 || !canAnyMove(next);
  return { board: next, afterMove, steps, merged, chain, gained, spawned, gameOver };
}
