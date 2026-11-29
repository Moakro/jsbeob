// Cloudflare Turnstile — 비회원 문의 글쓰기에만 (2026-11-29). 사이트 키는 PUBLIC_TURNSTILE_SITE_KEY.
// 보이지 않게(appearance: interaction-only) 그리고, 사람 확인이 꼭 필요할 때만 상자가 나타난다.
export const TURNSTILE_SITE_KEY: string = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY ?? "";
/** 서버(jsbeob-api/guest.ts GUEST_POST_ACTION)와 같은 값 */
export const GUEST_POST_ACTION = "guest_post";

const SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let loading: Promise<any> | null = null;
function load(): Promise<any> {
  const w = window as any;
  if (w.turnstile) return Promise.resolve(w.turnstile);
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = SRC;
      s.async = true;
      s.onload = () => resolve(w.turnstile);
      s.onerror = () => {
        loading = null;
        reject(new Error("turnstile load failed"));
      };
      document.head.appendChild(s);
    });
  }
  return loading;
}

/** el 에 위젯을 그린다. 토큰이 나오거나 만료되면 onToken(토큰 | null). 돌려주는 함수: reset / remove */
export async function mountTurnstile(el: HTMLElement, onToken: (t: string | null) => void) {
  const ts = await load();
  const id = ts.render(el, {
    sitekey: TURNSTILE_SITE_KEY,
    action: GUEST_POST_ACTION,
    appearance: "interaction-only",
    callback: (t: string) => onToken(t),
    "expired-callback": () => onToken(null),
    "error-callback": () => onToken(null),
  });
  return {
    reset: () => {
      onToken(null);
      ts.reset(id);
    },
    remove: () => ts.remove(id),
  };
}
