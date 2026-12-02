// Carrega o .env.test antes de qualquer outro import (os imports rodam na ordem em que aparecem).
// Importe este arquivo PRIMEIRO nos scripts de teste: o `dotenv/config` de src/config/env.ts não
// sobrescreve variáveis já definidas, então o .env de desenvolvimento não entra.
import { existsSync } from "node:fs";
import path from "node:path";
import dotenv from "dotenv";
import { assertTestDatabase } from "./guard.js";

const file = path.resolve(process.env.E2E_ENV_FILE ?? ".env.test");

if (!existsSync(file)) {
  throw new Error(`Arquivo ${file} não existe. Copie .env.test.example para .env.test.`);
}

dotenv.config({ path: file, override: true, quiet: true });
assertTestDatabase();
