// 자료 연결 엔진 연결부 — jsbeob 장소·인물 대상 보내기(설계 2.5·2.7 PUT /v1/entities, 4.7, 8장 P6).
// 엔진은 jsbeob DB 를 읽지 않으므로(2.4) 화면이 있는 대상(장소·지도 장소·인물 소개 글)을 이름·한자 이름·테마 안 이름(tag_links.label)·
// 소개 글 meta.aliases 와 함께 보낸다. 공용 사전(위키 표시 220종)과 같은 대상이면 엔진이 합친다(같은 종류·같은 이름, 또는 same_as).
// 대상 id 는 출처 키와 같은 모양('place:<id>', 'point:<id>', 'article:<id>') — 엔진 연결을 화면에 그릴 때 그대로 서랍 카드 종류·id 가 된다.

import { refHref } from "../blocks";
import { callEngine, engineOn } from "./client";

/**
 * 인물 소개 글(slug) → 공용 인물(위키 220종). 소개 글 제목('증산상제님')은 공용 사전 이름과 달라 자동으로 합쳐지지 않으므로 여기 적는다.
 * 오너 결정(2026-12-05): 화은당 = 강순임, 대선생·강증산·미륵존불 = 강증산. 구암 정사님 = 김병철(소개 글 '이름은 김병철', 분류안 '구암 = 김병철의 호').
 */
export const PERSON_SAME_AS = {
  "jeungsan-sangje": "person/강증산",
  hwaeundang: "person/강순임",
  guam: "person/김병철"
};

/** 테마 안 이름(tag_links.label) — 그 대상의 다른 이름 */
async function tagLabels(env) {
  const out = new Map();
  const rs = await env.DB.prepare("SELECT owner_type, owner_id, label FROM tag_links WHERE label IS NOT NULL AND trim(label) <> ''").all();
  for (const r of rs.results ?? []) {
    const k = `${r.owner_type}:${r.owner_id}`;
    out.set(k, [...(out.get(k) ?? []), r.label.trim()]);
  }
  return out;
}

/** 엔진에 보낼 jsbeob 대상 전부(공개된 것만) */
export async function jsbeobEntities(env) {
  const labels = await tagLabels(env);
  const out = [];
  const names = (...xs) => [...new Set(xs.flat().filter((x) => typeof x === "string" && x.trim()).map((x) => x.trim()))];
  const pl = await env.DB.prepare(
    `SELECT p.id, p.kind, p.slug, p.name, p.name_hanja, mp.id AS point_id
       FROM places p LEFT JOIN map_points mp ON mp.place_id = p.id AND mp.status = 'published'
      WHERE p.status = 'published' ORDER BY p.created_at`
  ).all();
  for (const r of pl.results ?? []) {
    const self = [`place:${r.id}`];
    if (r.point_id) self.push(`point:${r.point_id}`);
    out.push({
      kind: "place",
      id: `place:${r.id}`,
      title: r.name,
      url: refHref("place", r),
      aliases: names(r.name, r.name_hanja, labels.get(`place:${r.id}`) ?? [], r.point_id ? labels.get(`point:${r.point_id}`) ?? [] : []),
      meta: { self_keys: self }
    });
  }
  // 장소 자료와 이어지지 않은 지도 장소(지부·분원 등) — 장소와 이어진 지도 장소는 위 장소가 대신한다(같은 이름 둘이 되지 않게)
  const pt = await env.DB.prepare("SELECT id, name, name_hanja FROM map_points WHERE status = 'published' AND (place_id IS NULL OR place_id NOT IN (SELECT id FROM places WHERE status = 'published')) ORDER BY created_at").all();
  for (const r of pt.results ?? []) {
    out.push({ kind: "place", id: `point:${r.id}`, title: r.name, url: null, aliases: names(r.name, r.name_hanja, labels.get(`point:${r.id}`) ?? []), meta: {} });
  }
  const ar = await env.DB.prepare(
    "SELECT id, section, kind, slug, title, title_hanja, meta FROM articles WHERE section = 'about' AND kind = 'person' AND status = 'published' AND parent_id IS NULL ORDER BY created_at"
  ).all();
  for (const r of ar.results ?? []) {
    let meta: any = {};
    try {
      meta = JSON.parse(r.meta || "{}") ?? {};
    } catch {
      /* 깨진 meta 는 빈 것으로 */
    }
    const m: any = {};
    if (PERSON_SAME_AS[r.slug]) m.same_as = [PERSON_SAME_AS[r.slug]];
    out.push({
      kind: "person",
      id: `article:${r.id}`,
      title: r.title,
      url: refHref("article", r),
      aliases: names(r.title, r.title_hanja, Array.isArray(meta.aliases) ? meta.aliases : [], labels.get(`article:${r.id}`) ?? []),
      meta: m
    });
  }
  return out;
}

/** 대상 전부 보내기(엔진은 목록에 없는 jsbeob 대상을 지운다). 바뀐 것이 없으면 엔진 사전 지문도 그대로 */
export async function syncEntities(env) {
  if (!engineOn(env)) return { skipped: "engine-off" };
  const entities = await jsbeobEntities(env);
  const r = await callEngine(env, "PUT", "/v1/entities", { entities }, 15000);
  return r ? { entities: r.entities } : { entities: "failed" };
}
