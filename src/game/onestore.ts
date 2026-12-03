// 원스토어 웹게임 연동(원스토어용 빌드에서만 켜진다).
// 원스토어용 빌드(`npm run build:onestore`)는 index.html 맨 앞에 SDK 부트스트랩(onestore-bootstrap.js)을 넣고,
// 그 스크립트가 window.__onestore 를 만든다. 토스 빌드와 일반 브라우저에는 이 객체가 없어서 아래 함수들은 아무 일도 하지 않는다.

type OneStoreBridge = {
  // initializeAsync() 결과. 원스토어 앱 밖이면 { err: "Platform Not Supported" }
  ready: Promise<{ err?: string; playerId?: string }>;
  // 진행률 100 보고 → startGameAsync(). 앱이 로딩 화면을 지운다.
  start: () => Promise<unknown>;
};

const bridge = (): OneStoreBridge | undefined =>
  (window as unknown as { __onestore?: OneStoreBridge }).__onestore;

// 원스토어가 알려 주는 게임별 가명 사용자 ID(저장을 사용자마다 따로 하는 데 쓴다). 없으면 null.
export async function getOneStorePlayerId(timeoutMs = 2000): Promise<string | null> {
  const b = bridge();
  if (!b) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  try {
    const info = await Promise.race([b.ready, timeout]);
    return info && !info.err && info.playerId ? info.playerId : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// 게임 첫 화면이 뜬 뒤 한 번만 부른다.
let started = false;
export function notifyOneStoreReady() {
  if (started) return;
  started = true;
  const b = bridge();
  if (!b) return;
  b.start().catch((error: unknown) => console.error("원스토어 startGameAsync 실패:", error));
}
