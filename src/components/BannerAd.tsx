import { TossAds } from "@apps-in-toss/web-framework";
import { useEffect, useRef, useState } from "react";

// 개발 중에는 테스트 광고 ID를 쓴다. 출시용 ID는 .env의 VITE_BANNER_AD_GROUP_ID로 넣는다.
const AD_GROUP_ID = import.meta.env.VITE_BANNER_AD_GROUP_ID ?? "ait-ad-test-banner-id";

// SDK는 앱에서 한 번만 초기화한다(중복 호출 시 "Already initialized" 오류).
// StrictMode가 effect를 두 번 실행해도 안전하도록 모듈 단위로 상태를 둔다.
let initState: "idle" | "pending" | "done" | "failed" = "idle";
const waiters = new Set<() => void>();

function initTossAds(onReady: () => void) {
  if (initState === "done") return onReady();
  waiters.add(onReady);
  if (initState !== "idle") return;
  initState = "pending";
  TossAds.initialize({
    callbacks: {
      onInitialized: () => {
        initState = "done";
        waiters.forEach((fn) => fn());
        waiters.clear();
      },
      onInitializationFailed: (error) => {
        initState = "failed";
        console.error("Toss Ads SDK initialization failed:", error);
      },
    },
  });
}

function BannerAd() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(initState === "done");
  const supported = TossAds.initialize.isSupported() && TossAds.attachBanner.isSupported();

  useEffect(() => {
    if (!supported) return;
    const onReady = () => setReady(true);
    initTossAds(onReady);
    return () => {
      waiters.delete(onReady);
    };
  }, [supported]);

  useEffect(() => {
    if (!supported || !ready || !containerRef.current) return;
    const attached = TossAds.attachBanner(AD_GROUP_ID, containerRef.current, {
      theme: "auto",
      tone: "blackAndWhite",
      variant: "expanded",
      callbacks: {
        onNoFill: () => console.warn("표시할 광고가 없어요."),
        onAdFailedToRender: (payload) => console.error("광고 렌더링 실패:", payload.error.message),
      },
    });
    return () => attached?.destroy();
  }, [supported, ready]);

  // 미지원 환경(토스 앱 5.241.0 미만 등)에서는 빈 영역 대신 감춘다.
  if (!supported) return null;

  return <div ref={containerRef} className="banner-ad" aria-label="광고" />;
}

export default BannerAd;
