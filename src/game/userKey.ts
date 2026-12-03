import { User } from "@apps-in-toss/web-framework";

// 사용자 식별키(미니앱 안에서만 쓰는 고유 값). 같은 사용자는 앱을 지우거나 기기를 바꿔도 같은 값이다.
// 못 가져오면(토스 앱 밖, 오래된 앱 버전, 오류, 응답 없음) null을 돌려주고 게임은 그대로 시작한다.
export async function getUserKey(timeoutMs = 2000): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  const fetchKey = async (): Promise<string | null> => {
    try {
      const result = await User.getAnonymousKey();
      return result.type === "HASH" && result.hash ? result.hash : null;
    } catch {
      return null;
    }
  };
  try {
    return await Promise.race([fetchKey(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
