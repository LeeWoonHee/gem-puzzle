export const GEM_NAMES = ["", "루비", "사파이어", "에메랄드", "토파즈", "자수정", "오팔", "다이아몬드"];

// 보석 7단계 색: 밝은 면 / 기본 / 어두운 면
type Palette = { light: string; base: string; dark: string };

export const GEM_COLORS: Palette[] = [
  { light: "#fff", base: "#ccc", dark: "#888" }, // 0: 사용 안 함
  { light: "#ff9aa0", base: "#e5484d", dark: "#8a1626" }, // 1 루비
  { light: "#a3b4ff", base: "#4a68ec", dark: "#1c2c92" }, // 2 사파이어
  { light: "#7fe9b3", base: "#22a86c", dark: "#095a38" }, // 3 에메랄드
  { light: "#ffe0a0", base: "#f5a524", dark: "#a85f00" }, // 4 토파즈
  { light: "#dcb5ff", base: "#9b5de5", dark: "#52208c" }, // 5 자수정
  { light: "#ffc9e0", base: "#f06595", dark: "#a02a5b" }, // 6 오팔
  { light: "#ffffff", base: "#7fdcf2", dark: "#2a86a6" }, // 7 다이아몬드
];
