// 모악아카이브(자동화 아카이브 엔진) core — 순수 TypeScript(Workers·Node 둘 다), DB 없음.
// 설계: docs/design/link-engine.md. 이 폴더(link-engine/)는 jsbeob-api/·src/ 를 import 하지 않는다(2.9).

export * from "./types.ts";
export { DEFAULT_CONFIG, ENGINE_VERSION, type JudgeConfig } from "./config.ts";
export { normalize, stripMarkup, hash64, koreanNumber, hanjaNumber, readNumber } from "./normalize.ts";
export { coverage, pickSentences, keywords, KeywordScorer } from "./similarity.ts";
export { SEED, findWork, editionOfBook, type WorkDict, type WorkDef, type EditionDef, type AliasDef, type QualifierDef } from "./works.ts";
export { EditionIndex, indexChapter, chapterNumber, verseNumber, locusId, type ChapterInput } from "./loci.ts";
export { CitationMatcher, CITATION_MATCHER } from "./matchers/citation.ts";
export { resolveCitation, type Resolution } from "./resolvers/scripture.ts";
export { judge } from "./judge.ts";
export { analyzeSource, analyzeEntities, planWrites, mentionKey, fingerprint, entityMentionKey, entityFingerprint, agreesWithEditor, type RunDeps, type WritePlan } from "./runner.ts";
export { EntityDict, seedEntities, entityKey, parseEntityKey, cleanWikiName, type EntitySeed, type EntityDef, type EntityAliasDef, type EntityKind, type AliasMode } from "./entities.ts";
export { SHARED_ENTITIES } from "./entity-seed.ts";
export { TENANT_ALIAS_OVERRIDES, overrideAliases, type AliasOverride } from "./entity-overrides.ts";
export { AhoCorasick } from "./aho.ts";
export { findEntityMentions, judgeEntities, ENTITY_MATCHER, type EntityMention, type EntityVerdict } from "./matchers/entity.ts";
export type { SourceStore, LociStore, EntityStore, LinkStore, ExistingLink, RunLog, Budget } from "./ports.ts";
export { MemoryLociStore, type LibraryBook } from "./stores/memory.ts";
