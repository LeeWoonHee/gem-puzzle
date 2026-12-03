import { type CSSProperties, useEffect, useRef, useState } from "react";
import { GemShape } from "../components/Gem";
import SoundToggle from "../components/SoundToggle";
import {
  type Board,
  CELLS,
  type MoveResult,
  applyMove,
  findPath,
  gemCount,
  newBoard,
  reachable,
  stageTarget,
} from "../game/engine";
import { gatherSound, mergeHaptic, mergeSound, spawnSound, unlockAudio } from "../game/feedback";
import { GEM_COLORS, GEM_NAMES } from "../game/gemNames";
import type { SavedGame } from "../game/save";

// SVG 좌표계(유닛). 보드 크기는 CELLS의 위치에서 구한다.
const S = 30;
const SQRT3 = Math.sqrt(3);

function cellXY(i: number) {
  const c = CELLS[i];
  return { x: S * SQRT3 * (c.q + c.r / 2), y: S * 1.5 * c.r };
}

const XS = CELLS.map((_, i) => cellXY(i).x);
const YS = CELLS.map((_, i) => cellXY(i).y);
const VIEW_X = Math.min(...XS) - (SQRT3 * S) / 2;
const VIEW_Y = Math.min(...YS) - S;
const VIEW_W = Math.max(...XS) + (SQRT3 * S) / 2 - VIEW_X;
const VIEW_H = Math.max(...YS) + S - VIEW_Y;
const GEM_SIZE = 38;

function hexPoints(radius: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = ((60 * i - 30) * Math.PI) / 180;
    return `${(radius * Math.cos(a)).toFixed(2)},${(radius * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
}

// 보이는 칸은 틈을 위해 반지름을 살짝 줄이고, 터치 영역은 칸 전체를 덮는다
const HEX_POINTS = hexPoints(S - 1.5);
const HIT_POINTS = hexPoints(S);

const HINT = "보석을 눌러 옮겨 보세요.";

// 연출 시간(ms). App.css의 애니메이션 시간과 같은 값을 쓴다.
const STEP_MS = 70; // 보석이 한 칸 옮겨 가는 시간 (.moving-gem)
const CONVERGE_MS = 260; // 덩어리가 도착 칸으로 모이는 시간 (.merge-out)
const BURST_MS = 340; // 합쳐진 보석이 터지듯 나타나는 시간 (.gem-pop, .burst-*)
const FLOAT_MS = 900; // 점수 숫자가 떠오르는 시간 (.float-text)
const SPAWN_STAGGER_MS = 80; // 새 보석이 하나씩 나타나는 간격

type Status = "playing" | "clear" | "over";
// 옮기는 중 → 덩어리가 모이는 중 → 상위 보석이 나타나는 중(연쇄면 모이는 중으로 되돌아간다)
type Phase = "move" | "merge" | "burst";
type Anim = {
  phase: Phase;
  tier: number;
  from: number;
  path: number[]; // 옮기는 경로(from~to)
  step: number; // 경로에서 지금 있는 순번
  mergeIdx: number; // 몇 번째 합성인지
  result: MoveResult;
};
type Float = { id: number; cell: number; text: string };

// 기록을 남길 때 화면이 부모(App)에 알리는 내용. game이 null이면 이어할 판이 없다(게임 오버).
export type SaveUpdate = { game: SavedGame | null; stage: number; runScore: number };

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const cssVars = (vars: Record<string, string>) => vars as CSSProperties;

function GameScreen({
  initial,
  sound,
  onToggleSound,
  onExit,
  onSave,
}: {
  initial: SavedGame | null; // 이어하기로 들어오면 저장된 판, 새로 시작이면 null
  sound: boolean;
  onToggleSound: () => void;
  onExit: () => void;
  onSave: (update: SaveUpdate) => void;
}) {
  const [stage, setStage] = useState(initial?.stage ?? 1);
  const [board, setBoard] = useState<Board>(() => initial?.board ?? newBoard());
  const [score, setScore] = useState(initial?.score ?? 0);
  // 이미 클리어한 스테이지들에서 얻은 점수의 합(최고 점수는 이 합 + 지금 점수)
  const [banked, setBanked] = useState(initial?.banked ?? 0);
  const [selected, setSelected] = useState<number | null>(null);
  const [message, setMessage] = useState(HINT);
  const [status, setStatus] = useState<Status>("playing");
  const [anim, setAnim] = useState<Anim | null>(null);
  // 방금 새로 생겨서 나타나는 칸들
  const [spawn, setSpawn] = useState<number[]>([]);
  const [floats, setFloats] = useState<Float[]>([]);
  const floatId = useRef(0);

  const target = stageTarget(stage);
  const reach = selected === null ? null : reachable(board, selected);

  // 연출 중에 화면에 그릴 보드와 도착 칸
  const to = anim ? anim.path[anim.path.length - 1] : -1;
  let shown = board;
  if (anim?.phase === "merge") {
    shown = anim.mergeIdx === 0 ? anim.result.afterMove : anim.result.steps[anim.mergeIdx - 1].boardAfter;
  } else if (anim?.phase === "burst") {
    shown = anim.result.steps[anim.mergeIdx].boardAfter;
  }
  const converging =
    anim?.phase === "merge" ? new Set(anim.result.steps[anim.mergeIdx].cells.filter((c) => c !== to)) : null;

  function addFloat(cell: number, text: string) {
    const id = ++floatId.current;
    setFloats((f) => [...f, { id, cell, text }]);
    setTimeout(() => setFloats((f) => f.filter((x) => x.id !== id)), FLOAT_MS);
  }

  // 연출이 끝나면 결과(점수·새 보석·클리어/게임 오버)를 반영한다
  function commit(result: MoveResult) {
    const nextScore = score + result.gained;
    setBoard(result.board);
    setScore(nextScore);
    setSpawn(result.merged ? [] : result.spawned);
    if (!result.merged) spawnSound(result.spawned.length, SPAWN_STAGGER_MS);

    if (nextScore >= target || gemCount(result.board) === 1) {
      setMessage(`합쳐졌어요! +${result.gained}점`);
      setStatus("clear");
    } else if (result.gameOver) {
      setMessage("더 움직일 수 없어요.");
      setStatus("over");
    } else if (result.merged) {
      setMessage(
        result.chain > 1
          ? `${result.chain}연쇄! +${result.gained}점`
          : `합쳐졌어요! +${result.gained}점`,
      );
    } else {
      setMessage("새 보석이 생겼어요.");
    }
  }

  // 연출 타임라인: 옮기기 → (모이기 → 나타나기)×합성 횟수 → 결과 반영
  useEffect(() => {
    if (!anim) return;
    const last = anim.path.length - 1;
    const steps = anim.result.steps;
    let delay: number;
    let next: () => void;

    if (anim.phase === "move") {
      delay = anim.step === 0 ? 16 : STEP_MS;
      next = () => {
        if (anim.step < last) {
          setAnim({ ...anim, step: anim.step + 1 });
        } else if (steps.length > 0) {
          gatherSound();
          setAnim({ ...anim, phase: "merge", mergeIdx: 0 });
        } else {
          commit(anim.result);
          setAnim(null);
        }
      };
    } else if (anim.phase === "merge") {
      delay = CONVERGE_MS;
      next = () => {
        const step = steps[anim.mergeIdx];
        addFloat(to, `+${step.gained}`);
        mergeSound(step.newTier, anim.mergeIdx);
        mergeHaptic(step.newTier, anim.mergeIdx);
        setAnim({ ...anim, phase: "burst" });
      };
    } else {
      delay = BURST_MS;
      next = () => {
        if (anim.mergeIdx < steps.length - 1) {
          gatherSound();
          setAnim({ ...anim, phase: "merge", mergeIdx: anim.mergeIdx + 1 });
        } else {
          commit(anim.result);
          setAnim(null);
        }
      };
    }

    const id = setTimeout(next, delay);
    return () => clearTimeout(id);
    // commit·addFloat은 연출 중에 바뀌지 않는 score·target만 쓴다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anim]);

  // 판이 바뀔 때마다(내 차례가 끝날 때, 클리어, 게임 오버) 기기에 기록한다.
  // 클리어하면 다음 스테이지를 이어할 판으로 저장해 두어 앱을 꺼도 진행이 남는다.
  useEffect(() => {
    if (anim) return;
    const runScore = banked + score;
    if (status === "playing") {
      onSave({ game: { stage, score, banked, board }, stage, runScore });
    } else if (status === "clear") {
      onSave({
        game: { stage: stage + 1, score: 0, banked: runScore, board: newBoard(stage + 1) },
        stage: stage + 1,
        runScore,
      });
    } else {
      onSave({ game: null, stage, runScore });
    }
    // onSave는 부모가 매번 같은 동작을 하므로 의존성에서 뺀다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, score, banked, board, status]);

  function startStage(nextStage: number) {
    // 다음 스테이지로 가면 이번 점수를 합산하고, 처음부터 다시 하면 0으로 돌아간다
    setBanked(nextStage > stage ? banked + score : 0);
    setAnim(null);
    setSpawn([]);
    setFloats([]);
    setStage(nextStage);
    setBoard(newBoard(nextStage));
    setScore(0);
    setSelected(null);
    setMessage(HINT);
    setStatus("playing");
  }

  function handleCell(i: number) {
    unlockAudio();
    if (status !== "playing" || anim) return;

    if (board[i] > 0) {
      if (selected === i) {
        setSelected(null);
        setMessage(HINT);
      } else if (reachable(board, i).size === 0) {
        setSelected(null);
        setMessage("이 보석은 옮길 곳이 없어요.");
      } else {
        setSelected(i);
        setMessage("옮길 칸을 눌러 주세요.");
      }
      return;
    }

    if (selected === null) {
      setMessage(HINT);
      return;
    }

    const result = applyMove(board, selected, i, stage);
    if (!result) {
      setMessage("그 칸으로는 갈 수 없어요.");
      return;
    }

    setSelected(null);
    setSpawn([]);
    const path = findPath(board, selected, i);
    if (!path || prefersReducedMotion()) {
      // 애니메이션 없이 바로 반영해도 합성 소리·진동은 낸다
      result.steps.forEach((step, k) => {
        mergeSound(step.newTier, k, k * 0.35);
        setTimeout(() => mergeHaptic(step.newTier, k), k * 350);
      });
      commit(result);
      return;
    }
    setMessage("옮기는 중이에요.");
    setAnim({ phase: "move", tier: board[selected], from: selected, path, step: 0, mergeIdx: 0, result });
  }

  const progress = Math.min(100, Math.round((score / target) * 100));
  const toXY = to >= 0 ? cellXY(to) : { x: 0, y: 0 };

  return (
    <section className="screen game-screen" data-testid="game-screen">
      <header className="game-header">
        <div className="stat">
          <span className="stat-label">스테이지</span>
          <span className="stat-value">{stage}</span>
        </div>
        <SoundToggle on={sound} onToggle={onToggleSound} />
        <div className="stat stat-end">
          <span className="stat-label">점수 / 목표</span>
          <span className="stat-value">
            {score} <span className="stat-sub">/ {target}</span>
          </span>
        </div>
      </header>

      <div
        className="progress"
        role="progressbar"
        aria-label="목표 점수 진행"
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={Math.min(score, target)}
      >
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>

      <p className="game-message" aria-live="polite">
        {message}
      </p>

      <div className="board-wrap">
        <svg
          className="board"
          viewBox={`${VIEW_X} ${VIEW_Y} ${VIEW_W} ${VIEW_H}`}
          role="group"
          aria-label="보석 보드"
        >
          {CELLS.map((_, i) => {
            const { x, y } = cellXY(i);
            // 옮기는 중인 보석은 원래 칸에서 지우고 따로 그린다
            const tier = anim?.phase === "move" && anim.from === i ? 0 : shown[i];
            const isSelected = selected === i;
            const isReach = reach?.has(i) ?? false;
            const label = tier > 0 ? GEM_NAMES[tier] : isReach ? "옮길 수 있는 빈 칸" : "빈 칸";

            const spawnIdx = spawn.indexOf(i);
            const isBurst = anim?.phase === "burst" && i === to;
            const burstStep = isBurst ? anim.result.steps[anim.mergeIdx] : null;
            const gemClass = isBurst
              ? "gem-pop"
              : anim?.phase === "merge" && i === to
                ? "gem-charge"
                : spawnIdx >= 0
                  ? "gem-spawn"
                  : undefined;
            const delay = spawnIdx >= 0 ? `${spawnIdx * SPAWN_STAGGER_MS}ms` : "0ms";

            let gem = null;
            if (tier > 0) {
              const { x: tx, y: ty } = toXY;
              gem = converging?.has(i) ? (
                <g
                  key={`${i}-${tier}-out`}
                  className="merge-out"
                  style={cssVars({ "--dx": `${tx - x}px`, "--dy": `${ty - y}px` })}
                >
                  <GemShape tier={tier} size={GEM_SIZE} />
                </g>
              ) : (
                <g key={`${i}-${tier}`} className={gemClass} style={cssVars({ "--delay": delay })}>
                  <GemShape tier={tier} size={GEM_SIZE} />
                </g>
              );
            }

            return (
              <g
                key={i}
                transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`}
                role="button"
                tabIndex={0}
                aria-label={label}
                aria-pressed={tier > 0 ? isSelected : undefined}
                className="cell"
                onClick={() => handleCell(i)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleCell(i);
                  }
                }}
              >
                <polygon points={HIT_POINTS} fill="transparent" pointerEvents="all" />
                <polygon
                  points={HEX_POINTS}
                  className={`cell-bg${isReach ? " cell-reach" : ""}${isSelected ? " cell-selected" : ""}`}
                />
                {isReach && <circle r="5" className="cell-dot" pointerEvents="none" />}
                {gem}

                {spawnIdx >= 0 && tier > 0 && (
                  <circle
                    key={`ring-${i}-${tier}`}
                    r="18"
                    className="spawn-ring"
                    fill="none"
                    stroke={GEM_COLORS[tier].light}
                    strokeWidth="3"
                    style={cssVars({ "--delay": delay })}
                    pointerEvents="none"
                  />
                )}

                {burstStep && (
                  <g key={`burst-${anim?.mergeIdx}`} pointerEvents="none">
                    <circle
                      r="18"
                      className="burst-ring"
                      fill="none"
                      stroke={GEM_COLORS[burstStep.newTier || burstStep.tier].light}
                      strokeWidth="4"
                    />
                    {Array.from({ length: 8 }, (_, k) => {
                      const a = (Math.PI * 2 * k) / 8;
                      return (
                        <circle
                          key={k}
                          r="3.2"
                          className="burst-particle"
                          fill={GEM_COLORS[burstStep.newTier || burstStep.tier].light}
                          style={cssVars({
                            "--dx": `${(Math.cos(a) * 36).toFixed(1)}px`,
                            "--dy": `${(Math.sin(a) * 36).toFixed(1)}px`,
                          })}
                        />
                      );
                    })}
                  </g>
                )}
              </g>
            );
          })}

          {anim?.phase === "move" && (
            <g
              className="moving-gem"
              style={{
                transform: `translate(${cellXY(anim.path[anim.step]).x}px, ${cellXY(anim.path[anim.step]).y}px)`,
              }}
            >
              <GemShape tier={anim.tier} size={GEM_SIZE} />
            </g>
          )}

          {floats.map((f) => {
            const { x, y } = cellXY(f.cell);
            return (
              <g key={f.id} transform={`translate(${x.toFixed(2)} ${(y - 20).toFixed(2)})`} pointerEvents="none">
                <text className="float-text" textAnchor="middle" fontSize="18">
                  {f.text}
                </text>
              </g>
            );
          })}
        </svg>

        {status !== "playing" && (
          <div className="overlay" role="dialog" aria-modal="false" aria-label={status === "clear" ? "스테이지 클리어" : "게임 오버"}>
            <div className="overlay-card">
              <h2 className="overlay-title">{status === "clear" ? "스테이지 클리어" : "더 움직일 수 없어요"}</h2>
              <p className="overlay-body">
                {status === "clear" ? `스테이지 ${stage} · ` : "이번 판 "}
                {score}점
              </p>
              {status === "clear" ? (
                <button type="button" className="btn btn-primary" onClick={() => startStage(stage + 1)}>
                  다음 스테이지
                </button>
              ) : (
                <button type="button" className="btn btn-primary" onClick={() => startStage(1)}>
                  다시 시작
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={onExit}>
                메인으로
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="game-actions">
        <button type="button" className="btn btn-secondary" onClick={onExit}>
          그만하기
        </button>
      </div>
    </section>
  );
}

export default GameScreen;
