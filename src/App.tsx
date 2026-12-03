import { closeView, graniteEvent } from "@apps-in-toss/web-framework";
import { useEffect, useRef, useState } from "react";
import "./App.css";
import BannerAd from "./components/BannerAd";
import ConfirmDialog from "./components/ConfirmDialog";
import { GemDefs } from "./components/Gem";
import { confirmSound, setSoundEnabled, unlockAudio } from "./game/feedback";
import { EMPTY_SAVE, type SaveData, loadSave, writeSave } from "./game/save";
import { getOneStorePlayerId, notifyOneStoreReady } from "./game/onestore";
import { getUserKey } from "./game/userKey";
import GameScreen, { type SaveUpdate } from "./screens/GameScreen";
import MainScreen from "./screens/MainScreen";
import { useSafeArea } from "./useSafeArea";

// 확인 창: 게임에서 메인으로 나갈 때 / 앱을 종료할 때
type Dialog = "leave-game" | "exit-app" | null;

function App() {
  // null이면 기기 저장값을 아직 읽는 중이다
  const [save, setSave] = useState<SaveData | null>(null);
  const saveRef = useRef<SaveData>(EMPTY_SAVE);
  // 사용자 식별키. 저장을 사용자마다 따로 하는 데 쓴다(못 가져오면 null)
  const userKeyRef = useRef<string | null>(null);
  const [playing, setPlaying] = useState(false);
  // 이어하기로 들어갈 때만 저장된 판을 GameScreen에 넘긴다
  const [resume, setResume] = useState<SaveData["game"]>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  useSafeArea();

  useEffect(() => {
    let alive = true;
    (async () => {
      // 토스 식별키가 있으면 그것을, 없으면(원스토어 등) 원스토어가 준 가명 사용자 ID를 쓴다
      const userKey = (await getUserKey()) ?? (await getOneStorePlayerId());
      userKeyRef.current = userKey;
      const data = await loadSave(userKey);
      if (!alive) return;
      saveRef.current = data;
      setSave(data);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // 안드로이드 시스템 뒤로가기(iOS는 화면 가장자리 스와이프를 꺼 두었다).
  // 구독하면 기본 동작(앱 종료)이 막히므로 리스너는 계속 켜 두고, 종료는 확인을 받은 뒤 closeView()로 직접 한다.
  const backState = useRef<{ playing: boolean; dialog: Dialog }>({ playing: false, dialog: null });
  useEffect(() => {
    backState.current = { playing, dialog };
  }, [playing, dialog]);
  useEffect(() => {
    try {
      return graniteEvent.addEventListener("backEvent", {
        onEvent: () => {
          const { playing: inGame, dialog: open } = backState.current;
          // 확인 창이 떠 있으면 뒤로가기는 '계속하기'와 같다
          setDialog(open ? null : inGame ? "leave-game" : "exit-app");
        },
        onError: (error) => console.error("뒤로가기 이벤트 오류:", error),
      });
    } catch {
      // 토스 앱 밖에서는 이벤트가 없다
      return undefined;
    }
  }, []);

  // 저장값을 읽고 첫 화면이 뜬 뒤 원스토어 앱에 "게임 준비 끝"을 알린다(원스토어 빌드에서만 동작, 한 번만)
  useEffect(() => {
    if (save) notifyOneStoreReady();
  }, [save]);

  // 소리 설정을 소리 모듈에 반영한다(저장값을 읽은 뒤, 그리고 바꿀 때마다)
  useEffect(() => {
    if (save) setSoundEnabled(save.sound);
  }, [save]);

  function toggleSound() {
    const next: SaveData = { ...saveRef.current, sound: !saveRef.current.sound };
    saveRef.current = next;
    setSave(next);
    setSoundEnabled(next.sound);
    void writeSave(next, userKeyRef.current);
    if (next.sound) {
      unlockAudio();
      confirmSound();
    }
  }

  // 판이 진행될 때마다 최고 기록을 갱신하고 기기에 저장한다
  function handleSave({ game, stage, runScore }: SaveUpdate) {
    const prev = saveRef.current;
    const next: SaveData = {
      ...prev,
      bestScore: Math.max(prev.bestScore, runScore),
      bestStage: Math.max(prev.bestStage, stage),
      game,
    };
    saveRef.current = next;
    setSave(next);
    void writeSave(next, userKeyRef.current);
  }

  return (
    <main className="app" data-testid="apps-in-toss-starter">
      <GemDefs />
      {save &&
        (playing ? (
          <GameScreen
            initial={resume}
            sound={save.sound}
            onToggleSound={toggleSound}
            onExit={() => setPlaying(false)}
            onSave={handleSave}
          />
        ) : (
          <MainScreen
            save={save}
            onToggleSound={toggleSound}
            onStart={() => {
              unlockAudio();
              setResume(null);
              setPlaying(true);
            }}
            onContinue={() => {
              unlockAudio();
              setResume(save.game);
              setPlaying(true);
            }}
          />
        ))}

      {dialog === "leave-game" && (
        <ConfirmDialog
          title="그만할까요?"
          body="진행 상황은 저장돼요. 메인 화면으로 돌아가요."
          cancelLabel="계속하기"
          confirmLabel="그만하기"
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            setDialog(null);
            setPlaying(false);
          }}
        />
      )}
      {dialog === "exit-app" && (
        <ConfirmDialog
          title="앱을 종료할까요?"
          body="진행 상황은 저장돼요."
          cancelLabel="계속하기"
          confirmLabel="종료하기"
          onCancel={() => setDialog(null)}
          onConfirm={() => {
            setDialog(null);
            void closeView().catch(() => {});
          }}
        />
      )}

      <BannerAd />
    </main>
  );
}

export default App;
