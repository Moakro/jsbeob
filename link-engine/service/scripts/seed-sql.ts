// migrations/0002_seed.sql 다시 만들기: node --experimental-strip-types link-engine/service/scripts/seed-sql.ts
import fs from "node:fs";
import { seedSql } from "../src/seed.ts";

const out = new URL("../migrations/0002_seed.sql", import.meta.url);
fs.writeFileSync(out, seedSql());
console.log("wrote", out.pathname);
