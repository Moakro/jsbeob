// node --test 로 jsbeob-api/*.ts 를 불러올 때: 확장자 없는 상대 import('./client', '../blocks')를 .ts 로 푼다.
// (wrangler·vite 는 확장자 없이 묶지만 Node ESM 은 확장자가 있어야 한다.) 먼저 원래대로 풀어 보고 안 될 때만.
export async function resolve(spec, ctx, next) {
  try {
    return await next(spec, ctx);
  } catch (e) {
    if (spec.startsWith(".") && !/\.[cm]?[jt]s$/.test(spec)) {
      for (const ext of [".ts", "/index.ts", ".js"]) {
        try {
          return await next(spec + ext, ctx);
        } catch {}
      }
    }
    throw e;
  }
}
