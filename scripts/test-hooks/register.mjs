// node --import ./scripts/test-hooks/register.mjs — ts-resolve.mjs 를 붙인다(pnpm test:link)
import { register } from "node:module";
register("./ts-resolve.mjs", import.meta.url);
