// 휴대폰(터치) 화면 — 입력칸에 저절로 커서(focus)를 두면 자판이 올라와 화면을 가린다 (2026-12-04 오너)
// 사용자가 입력칸을 직접 누른 경우가 아니면 터치 기기에서는 입력칸 focus 를 하지 않고, 검색을 실행하면 자판을 내린다(blur).
// PC(마우스) 동작은 그대로.

/** 터치 기기인가 — share.ts 와 같은 기준 */
export const isTouch = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;

const NO_KEYBOARD = /^(button|checkbox|radio|range|color|file|submit|reset|image|hidden)$/;
/** 누르면 자판이 뜨는 칸인가(글 입력칸·textarea·contenteditable) */
const isTextEntry = (el: HTMLElement) =>
  el instanceof HTMLTextAreaElement ||
  el.isContentEditable ||
  (el instanceof HTMLInputElement && !el.readOnly && !NO_KEYBOARD.test(el.type));

/** 자동 focus — 터치 기기에서는 글 입력칸이면 하지 않는다(버튼 등은 그대로 focus) */
export function focusInput(el: HTMLElement | null | undefined, opts?: FocusOptions) {
  if (!el || (isTouch() && isTextEntry(el))) return;
  el.focus(opts);
}

/** 검색 실행 뒤 — 터치 기기에서는 입력칸 커서·자판을 내린다 */
export function blurOnTouch(el: HTMLElement | null | undefined) {
  if (el && isTouch() && document.activeElement === el) el.blur();
}
