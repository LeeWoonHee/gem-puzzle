import { GemRow } from "../components/Gem";
import SoundToggle from "../components/SoundToggle";
import type { SaveData } from "../game/save";

function MainScreen({
  save,
  onToggleSound,
  onStart,
  onContinue,
}: {
  save: SaveData;
  onToggleSound: () => void;
  onStart: () => void; // 새로 시작
  onContinue: () => void; // 저장된 판 이어하기
}) {
  const resume = save.game;
  const hasRecord = save.bestScore > 0 || save.bestStage > 0;

  return (
    <section className="screen main-screen" data-testid="main-screen">
      <div className="main-tools">
        <SoundToggle on={save.sound} onToggle={onToggleSound} />
      </div>

      <div className="hero">
        <img className="logo-mark" src={`${import.meta.env.BASE_URL}logo.svg`} alt="" width={80} height={80} />
        <h1 className="page-title">보석 퍼즐</h1>
        <p className="page-subtitle">같은 보석 5개를 맞붙여 보세요.</p>
      </div>

      <div className="tiers">
        <GemRow size={28} />
        {!hasRecord && <p className="legend-caption">왼쪽이 낮은 등급, 오른쪽이 높은 등급이에요.</p>}
      </div>

      {hasRecord && (
        <dl className="record" data-testid="record">
          <div className="record-item">
            <dt>최고 점수</dt>
            <dd>{save.bestScore}</dd>
          </div>
          <div className="record-item">
            <dt>최고 스테이지</dt>
            <dd>{save.bestStage}</dd>
          </div>
        </dl>
      )}

      {/* 규칙 설명은 처음 하는 사람에게만 보여 준다(기록이 있으면 화면을 줄인다) */}
      {!hasRecord && (
        <ol className="how-to">
          <li>보석을 누르고 빈 칸을 눌러 옮겨요.</li>
          <li>같은 보석이 5개 이상 맞닿으면 합쳐져요.</li>
          <li>합친 턴에는 새 보석이 생기지 않아요.</li>
        </ol>
      )}

      <div className="main-actions">
        {resume ? (
          <>
            <button type="button" className="btn btn-primary" onClick={onContinue}>
              이어하기 · 스테이지 {resume.stage}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onStart}>
              새로 시작
            </button>
          </>
        ) : (
          <button type="button" className="btn btn-primary" onClick={onStart}>
            시작하기
          </button>
        )}
      </div>
    </section>
  );
}

export default MainScreen;
