// migrations/0002_seed.sql·0005_entities.sql 다시 만들기: node --experimental-strip-types link-engine/service/scripts/seed-sql.ts
import fs from "node:fs";
import { entityOverrideSql, entitySeedSql, seedSql } from "../src/seed.ts";

const out = new URL("../migrations/0002_seed.sql", import.meta.url);
fs.writeFileSync(out, seedSql());
console.log("wrote", out.pathname);
// P6 공용 장소·인물·용어 사전
const ent = new URL("../migrations/0005_entities.sql", import.meta.url);
fs.writeFileSync(ent, entitySeedSql());
console.log("wrote", ent.pathname);
const ov = new URL("../migrations/0006_entity_overrides.sql", import.meta.url);
fs.writeFileSync(ov, entityOverrideSql());
console.log("wrote", ov.pathname);
