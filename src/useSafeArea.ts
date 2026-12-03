import { SafeAreaInsets } from "@apps-in-toss/web-framework";
import { useEffect } from "react";

// 게임 미니앱은 전체 화면이라 상태바(시간·배터리)와 홈 인디케이터 아래까지 콘텐츠가 깔린다.
// SDK의 안전 영역 값을 CSS 변수(--safe-top, --safe-bottom)로 넣어 두고, App.css가 여백으로 쓴다.
// (우측 상단 닫기(X) 버튼은 top+5(iOS)/top+10(Android) 위치에 있어 헤더를 그 아래로 내린다.)
export function useSafeArea() {
  useEffect(() => {
    const root = document.documentElement;
    const apply = (insets: { top: number; bottom: number }) => {
      root.style.setProperty("--safe-top", `${insets.top}px`);
      root.style.setProperty("--safe-bottom", `${insets.bottom}px`);
    };

    // 토스 앱 밖(일반 브라우저 등)에서는 값을 못 읽을 수 있다. 그때는 CSS의 env() 값을 쓴다.
    try {
      apply(SafeAreaInsets.get());
      return SafeAreaInsets.subscribe({ onEvent: apply });
    } catch {
      return undefined;
    }
  }, []);
}
