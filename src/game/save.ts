import { Storage } from "@apps-in-toss/web-framework";
import { CELLS, MAX_TIER } from "./engine";

// 기기 저장(앱인토스 Storage). 토스 앱을 지우면 함께 지워진다. 키 하나에 JSON으로 담는다.
// 사용자 식별키가 있으면 키에 붙여 사용자마다 따로 저장한다(같은 폰에서 토스 계정을 바꿔도 기록이 섞이지 않는다).
// 식별키를 못 가져온 경우에만 접미사 없는 기본 키를 쓴다.
const BASE_KEY = "gem-puzzle:save:v1";
const keyFor = (userKey: string | null) => (userKey ? `${BASE_KEY}:${userKey}` : BASE_KEY);

// 진행 중인 판. banked는 이미 클리어한 스테이지들에서 얻은 점수의 합이다.
export type SavedGame = { stage: number; score: number; banked: number; board: number[] };
export type SaveData = {
  bestScore: number; // 한 판(스테이지를 이어서 한 번 도전)에서 얻은 총점의 최고 기록
  bestStage: number; // 도달한 가장 높은 스테이지
  game: SavedGame | null; // 이어할 판. 게임 오버가 되면 null
  sound: boolean; // 소리 켜기/끄기(기본 켜짐)
};

export const EMPTY_SAVE: SaveData = { bestScore: 0, bestStage: 0, game: null, sound: true };

const isInt = (v: unknown, min: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min;

function parseGame(v: unknown): SavedGame | null {
  if (typeof v !== "object" || v === null) return null;
  const g = v as Record<string, unknown>;
  if (!isInt(g.stage, 1) || !isInt(g.score, 0) || !isInt(g.banked, 0)) return null;
  const board = g.board;
  if (!Array.isArray(board) || board.length !== CELLS.length) return null;
  if (!board.every((t) => isInt(t, 0) && t <= MAX_TIER)) return null;
  if (!board.some((t) => t > 0)) return null;
  return { stage: g.stage, score: g.score, banked: g.banked, board: board as number[] };
}

// 깨졌거나 모르는 모양이면 기본값으로 돌아간다(앱이 죽지 않게)
function parse(raw: string | null): SaveData {
  if (!raw) return EMPTY_SAVE;
  try {
    const d = JSON.parse(raw) as Record<string, unknown>;
    return {
      bestScore: isInt(d.bestScore, 0) ? d.bestScore : 0,
      bestStage: isInt(d.bestStage, 0) ? d.bestStage : 0,
      game: parseGame(d.game),
      sound: d.sound !== false,
    };
  } catch {
    return EMPTY_SAVE;
  }
}

// 토스 앱 밖(일반 브라우저 개발 환경)에서 Storage를 못 쓸 때는 localStorage로 대신한다
async function read(key: string): Promise<string | null> {
  try {
    return await Storage.getItem(key);
  } catch {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }
}

async function write(key: string, value: string): Promise<void> {
  try {
    await Storage.setItem(key, value);
  } catch {
    try {
      localStorage.setItem(key, value);
    } catch {
      // 저장하지 못해도 게임은 계속 한다
    }
  }
}

// 읽기가 오래 걸리거나 응답이 없어도 화면이 빈 채로 멈추지 않게, 정해진 시간(기본 3초)이 지나면
// 저장값 없이 시작한다. 이때 늦게 도착한 값은 쓰지 않는다.
export async function loadSave(userKey: string | null = null, timeoutMs = 3000): Promise<SaveData> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    return parse(await Promise.race([read(keyFor(userKey)), timeout]));
  } finally {
    clearTimeout(timer);
  }
}

export function writeSave(data: SaveData, userKey: string | null = null): Promise<void> {
  return write(keyFor(userKey), JSON.stringify(data));
}
