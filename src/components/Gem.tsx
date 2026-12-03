import { GEM_COLORS, GEM_NAMES } from "../game/gemNames";

// 보석 7단계. 단계마다 컷(실루엣)과 색이 다르다. 면(facet)을 나누고 빛이 왼쪽 위에서 온다고 보고 밝기를 준다.
type P = [number, number];
type Facet = { pts: P[]; b: number }; // b: 밝기(-1 어둡게 ~ 1 밝게)

const LIGHT: P = [-0.7, -0.7];

// 바깥 꼭짓점과 중심으로 테이블(안쪽 면)과 사다리꼴 면들을 만든다
function cut(outer: P[], c: P, k: number): { inner: P[]; facets: Facet[] } {
  const inner = outer.map((p): P => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]);
  const facets = outer.map((p, i) => {
    const j = (i + 1) % outer.length;
    const mx = (p[0] + outer[j][0]) / 2 - c[0];
    const my = (p[1] + outer[j][1]) / 2 - c[1];
    const len = Math.hypot(mx, my) || 1;
    return {
      pts: [p, outer[j], inner[j], inner[i]] as P[],
      b: (mx * LIGHT[0] + my * LIGHT[1]) / len,
    };
  });
  return { inner, facets };
}

const circle: P[] = Array.from({ length: 16 }, (_, i): P => {
  const a = (Math.PI * 2 * i) / 16 - Math.PI / 2;
  return [50 + 43 * Math.cos(a), 50 + 43 * Math.sin(a)];
});

type Cut = { outer: P[]; center: P; k: number };

const CUTS: Record<number, Cut> = {
  1: { outer: [[50, 6], [92, 50], [50, 94], [8, 50]], center: [50, 50], k: 0.5 }, // 루비: 마름모
  2: { outer: circle, center: [50, 50], k: 0.55 }, // 사파이어: 라운드 브릴리언트
  3: { outer: [[26, 8], [74, 8], [92, 26], [92, 74], [74, 92], [26, 92], [8, 74], [8, 26]], center: [50, 50], k: 0.58 }, // 에메랄드: 스텝 컷
  4: { outer: [[50, 6], [88, 28], [88, 72], [50, 94], [12, 72], [12, 28]], center: [50, 50], k: 0.52 }, // 토파즈: 육각
  5: { outer: [[50, 6], [94, 84], [6, 84]], center: [50, 58], k: 0.5 }, // 자수정: 삼각
  6: { outer: [[50, 6], [94, 38], [77, 90], [23, 90], [6, 38]], center: [50, 56], k: 0.52 }, // 오팔: 오각
};

// 다이아몬드는 옆모습(크라운·파빌리온) 컷
const DIAMOND_OUTER: P[] = [[22, 12], [78, 12], [94, 36], [50, 92], [6, 36]];
const DIAMOND_FACETS: Facet[] = [
  { pts: [[6, 36], [22, 12], [34, 36]], b: 0.5 },
  { pts: [[22, 12], [50, 12], [34, 36]], b: 0.9 },
  { pts: [[50, 12], [34, 36], [66, 36]], b: 0.55 },
  { pts: [[50, 12], [78, 12], [66, 36]], b: 0.1 },
  { pts: [[78, 12], [94, 36], [66, 36]], b: -0.5 },
  { pts: [[6, 36], [34, 36], [50, 92]], b: 0.2 },
  { pts: [[34, 36], [66, 36], [50, 92]], b: 0.4 },
  { pts: [[66, 36], [94, 36], [50, 92]], b: -0.65 },
];

const pts = (list: P[]) => list.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");

function Overlay({ facets }: { facets: Facet[] }) {
  return (
    <>
      {facets.map((f, i) => (
        <polygon
          key={i}
          points={pts(f.pts)}
          fill={f.b >= 0 ? "#fff" : "#000"}
          opacity={f.b >= 0 ? 0.55 * f.b : 0.4 * -f.b}
        />
      ))}
    </>
  );
}

// 100×100 상자 안에 그리는 보석
function Jewel({ tier }: { tier: number }) {
  const body = `url(#gem-body-${tier})`;
  const rim = { stroke: GEM_COLORS[tier].dark, strokeWidth: 2.5, strokeLinejoin: "round" as const };

  if (tier >= 7) {
    return (
      <g>
        <polygon points={pts(DIAMOND_OUTER)} fill={body} {...rim} />
        <Overlay facets={DIAMOND_FACETS} />
        <polyline points="6,36 94,36" fill="none" stroke="#fff" strokeOpacity={0.5} strokeWidth={1.5} />
        <ellipse cx="34" cy="22" rx="8" ry="3" transform="rotate(-25 34 22)" fill="#fff" opacity={0.9} />
        <circle cx="66" cy="62" r="2.2" fill="#fff" opacity={0.6} />
      </g>
    );
  }

  const { outer, center, k } = CUTS[tier];
  const { inner, facets } = cut(outer, center, k);
  return (
    <g>
      <polygon points={pts(outer)} fill={body} {...rim} />
      <Overlay facets={facets} />
      <polygon
        points={pts(inner)}
        fill={`url(#gem-table-${tier})`}
        stroke="#fff"
        strokeOpacity={0.5}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      <ellipse
        cx={center[0] - 13}
        cy={center[1] - 15}
        rx="7.5"
        ry="3"
        transform={`rotate(-40 ${center[0] - 13} ${center[1] - 15})`}
        fill="#fff"
        opacity={0.85}
      />
      <circle cx={center[0] + 12} cy={center[1] + 14} r="2" fill="#fff" opacity={0.55} />
    </g>
  );
}

// 그라데이션 정의. 앱에서 한 번만 그리면 모든 보석 SVG가 id로 가져다 쓴다.
export function GemDefs() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
      <defs>
        {[1, 2, 3, 4, 5, 6, 7].map((t) => (
          <g key={t}>
            <linearGradient id={`gem-body-${t}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={GEM_COLORS[t].light} />
              <stop offset="0.45" stopColor={GEM_COLORS[t].base} />
              <stop offset="1" stopColor={GEM_COLORS[t].dark} />
            </linearGradient>
            <linearGradient id={`gem-table-${t}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={GEM_COLORS[t].light} />
              <stop offset="1" stopColor={GEM_COLORS[t].base} />
            </linearGradient>
          </g>
        ))}
      </defs>
    </svg>
  );
}

// 보드 안에서 쓰는 <g> 버전(부모 SVG의 좌표계에 맞춰 크기를 정한다)
export function GemShape({ tier, size }: { tier: number; size: number }) {
  const scale = size / 100;
  return (
    <g transform={`translate(${-size / 2} ${-size / 2}) scale(${scale})`} pointerEvents="none">
      <Jewel tier={tier} />
    </g>
  );
}

// 단독으로 놓는 아이콘 버전
export function Gem({ tier, size = 28 }: { tier: number; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={GEM_NAMES[tier]}>
      <Jewel tier={tier} />
    </svg>
  );
}

// 낮은 등급부터 높은 등급까지 한 줄로
export function GemRow({ size = 28 }: { size?: number }) {
  return (
    <div className="gem-row">
      {[1, 2, 3, 4, 5, 6, 7].map((t) => (
        <Gem key={t} tier={t} size={size} />
      ))}
    </div>
  );
}
