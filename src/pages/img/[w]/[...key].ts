// 화면 크기에 맞춘 업로드 사진 — 사진 창고 원본(WebP)을 정해진 폭으로 줄여 WebP 로 내보낸다 (2026-12-01 속도 개선)
// 예: /img/960/media/2026/09/<id>.webp → API 의 /api/files/media/2026/09/<id>.webp 를 Cloudflare Images(IMAGES 바인딩)로 960px 폭.
// 첫 화면 모바일 히어로처럼 원본(1920px)이 필요 없는 곳에 쓴다. 원본보다 크게 늘리지는 않는다(scale-down).
// 결과는 에지 캐시에 오래 둔다(업로드 사진은 파일 이름이 바뀌지 않는다 — /og 와 같은 방식).
import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
// 허용 폭은 src/lib/img.ts (아무 숫자나 받으면 변환 횟수가 늘어난다)
import { IMG_WIDTHS } from "../../../lib/img";

export const prerender = false;

const KEY_RE = /^media\/[A-Za-z0-9/_-]+\.webp$/;

export const GET: APIRoute = async ({ params, request, locals }) => {
  const w = Number(params.w);
  const key = params.key ?? "";
  if (!IMG_WIDTHS.includes(w as any) || !KEY_RE.test(key) || key.includes(".."))
    return new Response("not found", { status: 404 });
  const edge = (globalThis as any).caches?.default as Cache | undefined;
  const cacheKey = new Request(new URL(`/img/${w}/${key}`, request.url).toString());
  const hit = await edge?.match(cacheKey).catch(() => undefined);
  if (hit) return hit;

  const api = (env as any).API as Fetcher | undefined;
  const images = (env as any).IMAGES as ImagesBinding | undefined;
  if (!api) return new Response("api binding missing", { status: 502 });
  const src = await api.fetch(new Request(new URL(`/api/files/${key}`, request.url)));
  if (!src.ok || !src.body) return new Response("not found", { status: 404 });
  // 변환 기능이 없으면 원본을 그대로(보이는 그림은 같다)
  const passthrough = () =>
    new Response(src.body, {
      headers: { "Content-Type": src.headers.get("Content-Type") ?? "image/webp", "Cache-Control": "public, max-age=3600" },
    });
  if (!images) return passthrough();

  let res: Response;
  try {
    const out = await images
      .input(src.body)
      .transform({ width: w, fit: "scale-down" })
      .output({ format: "image/webp", quality: 85 });
    res = new Response(out.image(), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch {
    // 변환 실패 — 원본 주소로 보낸다(본문은 이미 읽기 시작했을 수 있어 다시 받게 한다)
    return Response.redirect(new URL(`/api/files/${key}`, request.url).toString(), 302);
  }
  const put = edge?.put(cacheKey, res.clone()).catch(() => {});
  const wait = (locals as any).cfContext?.waitUntil;
  if (put && wait) wait.call((locals as any).cfContext, put);
  return res;
};
