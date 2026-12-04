// 응답·오류 모양(2.7: 응답 JSON).

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message?: string) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8" } });
}

export function errorResponse(e: unknown): Response {
  if (e instanceof HttpError) return json({ error: e.code, message: e.message }, e.status);
  console.error(e);
  return json({ error: "internal", message: "엔진 내부 오류" }, 500);
}

export async function readJson<T>(req: Request, maxBytes = 2_000_000): Promise<T> {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "too_large", `본문이 너무 큽니다(최대 ${maxBytes}자)`);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new HttpError(400, "bad_json", "JSON 본문이 아닙니다");
  }
}

export function need(cond: unknown, message: string): asserts cond {
  if (!cond) throw new HttpError(400, "bad_request", message);
}
