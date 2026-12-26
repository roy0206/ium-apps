import {theme} from 'antd';

/* ═══ 시안의 값 — `tokens.css` 의 색을 antd 의 seed/map token 으로 옮긴 것 ═══════════════
 *
 * 값은 지금 화면의 `src/tokens.css` 에서 그대로 가져왔다(밝은 판 = 옵시디언 `.theme-light`, 어두운 판 =
 * `.theme-dark`). 다른 것은 **빽빽함**이다 — R: 「앱 안에 앱들이 떠 있는거니까 라운드 같은거로 공간을 잡아먹는
 * 디자인 보단 최대한 빽빽한 편이 낫지 않을까」. 그래서
 *   · `compactAlgorithm` 을 건다(antd 가 간격·높이를 한 단 줄인다),
 *   · seed `controlHeight` 를 28 로 내려 compact 뒤의 단추·입력 높이가 24 가 되게 한다(지금 화면 30),
 *   · 모서리는 2(지금 화면 단추 5 · 목록 줄 8).
 *
 * **바탕 세 단계**(2차): 내장 부분(작업줄 · 양옆 슬롯의 그릇)이 가장 가라앉고(`shell`), frame 의 몸이 가장 밝다
 * (`frame` — 양옆 슬롯에 들어앉은 frame 도 같다). 가운데 단계(`mid`)는 작업줄 항목의 hover·선택에만 쓴다. antd 에서
 * 입력·단추의 바탕은 `colorBgContainer` 이므로, 작업줄은 그 값을 `shell` 로 바꾼 중첩 `ConfigProvider` 아래에 둔다
 * (`shellTheme`). 선은 둘 — 가운데 칸 사이(`divider`, 1차의 선은 너무 옅었다는 R 의 지적으로 진하게), 슬롯에
 * 들어앉은 판의 테두리(`frameEdge`).
 */

const LIGHT = {
  bg: '#ffffff', surface2: '#fafafa', surface3: '#efefef', sidebar: '#f6f6f6',
  frame: '#ffffff', shell: '#e4e4e4', mid: '#efefef', divider: '#c2c2c2', frameEdge: '#cdcdcd',
  hover: 'rgba(0, 0, 0, .067)', line: '#e4e4e4', lineStrong: '#dadada', lineFocus: '#bdbdbd',
  ink: '#222222', ink2: '#5c5c5c', ink3: '#ababab',
  // hsl(258, 88%, 66%) — antd 의 색 셈이 hex 를 가장 확실히 읽으므로 hex 로 적는다.
  accent: '#8a5cf5', accentBg: 'rgba(138, 92, 245, .15)',
  ok: '#08b94e', warn: '#ec7500', bad: '#e93147',
};
const DARK = {
  bg: '#1c1c1c', surface2: '#232323', surface3: '#2e2e2e', sidebar: '#282828',
  frame: '#1c1c1c', shell: '#0e0e0e', mid: '#181818', divider: '#4a4a4a', frameEdge: '#383838',
  hover: 'rgba(255, 255, 255, .067)', line: '#333333', lineStrong: '#3f3f3f', lineFocus: '#555555',
  ink: '#dadada', ink2: '#b3b3b3', ink3: '#666666',
  accent: '#8a5cf5', accentBg: 'rgba(138, 92, 245, .15)',
  ok: '#44cf6e', warn: '#e9973f', bad: '#fb464c',
};

export const palette = (dark) => (dark ? DARK : LIGHT);

/* compact 가 글자를 깎는 것을 되돌리는 셈 — antd 의 `compactAlgorithm` 은 **seed 의 작은 글자(fontSizeSM)를 본문
   글자로 삼는데**, 그 값은 늘 짝수로 내려 깎인다(`genFontSizes` — floor(ceil(base·e^-0.2)/2)·2). seed 13 이면 본문이
   10px 가 되고, seed 를 무엇으로 줘도 13px 은 나오지 않는다(12 아니면 14). 그래서 compact 뒤에 서는 셈 하나를 더
   얹어 글자 칸만 지금 화면의 값(본문 13 · 작은 글자 12 · 줄 높이 1.5)으로 되돌린다. 간격·높이는 compact 그대로. */
const UI_FONT = {fontSize: 13, fontSizeSM: 12, fontSizeLG: 14, fontSizeXL: 16,
                 fontSizeHeading1: 20, fontSizeHeading2: 18, fontSizeHeading3: 16, fontSizeHeading4: 15, fontSizeHeading5: 14,
                 lineHeight: 1.5, lineHeightSM: 1.5, lineHeightLG: 1.5,
                 fontHeight: 20, fontHeightSM: 18, fontHeightLG: 21,
                 // compact 의 작은 단추(controlHeight × 0.75 = 18px)는 13px 글자에 비해 낮다 — 20 으로 받친다.
                 controlHeightSM: 20};
const keepUiFont = (seed, map) => ({...map, ...UI_FONT});

// spike A3: Windows 한글 글꼴(맑은 고딕)을 Segoe UI 뒤에 — 없으면 Qt WebEngine 이 sans-serif 를 Qt 기본값으로 덮어 한글이 Windows 대체 글꼴로 간다
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", "Malgun Gothic", Roboto, "Noto Sans KR", "Apple SD Gothic Neo", sans-serif';

/** frame 안(앱)의 테마 — 본문 바탕. */
export function frameTheme(dark) {
  const c = palette(dark);
  return {
    algorithm: dark ? [theme.darkAlgorithm, theme.compactAlgorithm, keepUiFont]
                     : [theme.compactAlgorithm, keepUiFont],
    token: {
      colorPrimary: c.accent, colorInfo: c.accent, colorLink: c.accent,
      colorSuccess: c.ok, colorWarning: c.warn, colorError: c.bad,
      colorText: c.ink, colorTextSecondary: c.ink2, colorTextTertiary: c.ink3, colorTextQuaternary: c.ink3,
      colorBgContainer: c.bg, colorBgElevated: c.bg, colorBgLayout: c.sidebar,
      colorBorder: c.lineStrong, colorBorderSecondary: c.line, colorSplit: c.line,
      colorFillAlter: c.surface2, colorFillContent: c.hover,
      fontFamily: FONT, fontSize: 13,
      controlHeight: 28,
      borderRadius: 2, borderRadiusSM: 2, borderRadiusXS: 1, borderRadiusLG: 3, borderRadiusOuter: 2,
      wireframe: false, motionDurationMid: '0.1s', motionDurationSlow: '0.14s',
    },
    components: {
      // 탭 — 이제 칸의 머리 줄이 아니라 일정 앱 안의 화면 고르기(달력·알람)에만 쓴다.
      Tabs: {horizontalMargin: '0', titleFontSizeSM: 13, itemColor: c.ink3, itemHoverColor: c.ink2,
             itemSelectedColor: c.ink, itemActiveColor: c.ink},
      Splitter: {splitBarSize: 1, splitTriggerSize: 5, splitBarDraggableSize: 0},
      Tree: {titleHeight: 22, nodeSelectedBg: c.accentBg, nodeHoverBg: c.hover, indentSize: 12},
      Collapse: {headerPadding: '2px 0', contentPadding: '4px 0 8px', headerBg: 'transparent'},
      Modal: {titleFontSize: 15},
      Segmented: {itemSelectedBg: c.surface3},
      // 날짜 고르개 판 — 7칸 × 24px(기본 30px)로 좁혀 220px frame 에도 들어가게(반응형 전수 2026-12-25)
      DatePicker: {cellWidth: 24, cellHeight: 20, textHeight: 26, withoutTimeCellHeight: 34},
    },
  };
}

/** 내장 부분(작업줄)의 테마 — 같은 부품, 바탕만 가장 가라앉은 단계(`shell`)로. */
export function shellTheme(dark) {
  const c = palette(dark);
  return {token: {colorBgContainer: c.shell}};
}

/** 손으로 쓴 CSS(`proto.css`)가 읽는 변수. 뿌리 하나에 얹고 frame 안까지 내려간다. */
export function cssVars(dark) {
  const c = palette(dark);
  return {
    '--p-frame': c.frame, '--p-shell': c.shell, '--p-mid': c.mid, '--p-divider': c.divider,
    '--p-frame-edge': c.frameEdge,
    '--p-slot-pad': (new URLSearchParams(location.search).get('inset') === '5' ? '5px' : '3px'),
    '--p-menu-h': '24px', '--p-dock-gap': '8px', '--p-dock-h': '38px',
    // dock(5차) — glass 의 판과 bare 의 icon 후광. 어두운 바탕은 판을 어둡게, 후광을 검게.
    ...(dark ? {
      '--p-dock-glass': 'rgba(44, 44, 44, .55)', '--p-dock-rim': 'rgba(255, 255, 255, .09)',
      '--p-dock-shadow': '0 4px 18px rgba(0, 0, 0, .55), 0 1px 3px rgba(0, 0, 0, .5)',
      '--p-dock-halo': 'drop-shadow(0 0 1.5px #000) drop-shadow(0 0 4px rgba(0, 0, 0, .95))',
    } : {
      '--p-dock-glass': 'rgba(255, 255, 255, .55)', '--p-dock-rim': 'rgba(0, 0, 0, .08)',
      '--p-dock-shadow': '0 4px 16px rgba(0, 0, 0, .14), 0 1px 3px rgba(0, 0, 0, .08)',
      '--p-dock-halo': 'drop-shadow(0 0 1.5px #fff) drop-shadow(0 0 4px rgba(255, 255, 255, .95)) drop-shadow(0 1px 1px rgba(0, 0, 0, .25))',
    }),
    // 칸 경계 모양(`?edge=`)의 그림자·막 — 어두운 바탕은 어두운 그림자가 묻혀 더 진하게, 지금 쓰는 칸의 빛은 밝은 강조색
    ...(dark ? {
      '--p-sh-inset': 'inset 0 0 10px rgba(0, 0, 0, .75)',
      '--p-sh-soft': 'inset 0 0 8px rgba(0, 0, 0, .55)',
      '--p-sh-edge': 'inset 0 0 4px rgba(0, 0, 0, .7)',
      '--p-sh-active': 'inset 0 0 12px rgba(160, 125, 255, .22)',
      '--p-sh-hover': 'inset 0 0 14px rgba(160, 125, 255, .5)',
      '--p-sh-lift': '0 0 0 1px rgba(255, 255, 255, .05), 0 1px 3px rgba(0, 0, 0, .8)',
      '--p-sh-bar': 'rgba(0, 0, 0, .6)',
      '--p-veil': 'rgba(0, 0, 0, .22)', '--p-veil-soft': 'rgba(0, 0, 0, .14)',
    } : {
      '--p-sh-inset': 'inset 0 0 8px rgba(0, 0, 0, .13)',
      '--p-sh-soft': 'inset 0 0 6px rgba(0, 0, 0, .09)',
      '--p-sh-edge': 'inset 0 0 4px rgba(0, 0, 0, .12)',
      '--p-sh-active': 'inset 0 0 12px rgba(138, 92, 245, .26)',
      '--p-sh-hover': 'inset 0 0 14px rgba(138, 92, 245, .45)',
      '--p-sh-lift': '0 0 0 1px rgba(0, 0, 0, .04), 0 1px 3px rgba(0, 0, 0, .14)',
      '--p-sh-bar': 'rgba(0, 0, 0, .08)',
      '--p-veil': 'rgba(0, 0, 0, .035)', '--p-veil-soft': 'rgba(0, 0, 0, .02)',
    }),
    '--p-bg': c.bg, '--p-surface-2': c.surface2, '--p-surface-3': c.surface3, '--p-sidebar': c.sidebar,
    '--p-hover': c.hover, '--p-line': c.line, '--p-line-strong': c.lineStrong, '--p-line-focus': c.lineFocus,
    '--p-ink': c.ink, '--p-ink-2': c.ink2, '--p-ink-3': c.ink3,
    '--p-accent': c.accent, '--p-accent-bg': c.accentBg,
    '--p-ok': c.ok, '--p-warn': c.warn, '--p-bad': c.bad,
    // 간격 — 지금 화면의 4 의 배수에서 한 단씩 줄였다(빽빽함). 글자는 그대로 13/12.
    '--p-sp-0-5': '2px', '--p-sp-1': '4px', '--p-sp-2': '6px', '--p-sp-3': '8px',
    '--p-fs-sm': '12px', '--p-fs-md': '13px',
    '--p-ctl': '24px', '--p-r': '2px',
    '--p-font': FONT,
  };
}
