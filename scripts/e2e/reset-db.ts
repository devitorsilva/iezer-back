// Recria o banco de testes do zero e aplica o seed determinístico.
// Uso: npm run test:db:reset (precisa do Docker).
//
// Não usa `prisma migrate reset`: recria o container do docker-compose.test.yml (dados em tmpfs, então
// o banco nasce vazio) e aplica os migration.sql com o psql do container, na ordem do banco real
// (migrations.ts). Nenhum comando apaga dados de um banco existente; só o container local é descartado.
import "./load-env.js";
import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import { readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertTestDatabase, TEST_DATABASE_NAME } from "./guard.js";
import { migrationFiles } from "./migrations.js";

const CONTAINER = "iezer-postgres-test";

const backRoot = fileURLToPath(new URL("../../", import.meta.url));

function run(command: string, args: string[], options: SpawnSyncOptions = {}) {
  const result = spawnSync(command, args, { stdio: "inherit", cwd: backRoot, ...options });
  if (result.status !== 0) {
    console.error(`[e2e] falhou: ${command} ${args.join(" ")}`);
    process.exit(result.status ?? 1);
  }
}

// Conferido de novo logo antes de mexer no banco.
assertTestDatabase();

run("docker", ["compose", "-f", "docker-compose.test.yml", "up", "-d", "--force-recreate", "--wait"]);

const migrations = migrationFiles(path.join(backRoot, "prisma", "migrations"));
for (const migration of migrations) {
  run("docker", ["exec", "-i", CONTAINER, "psql", "-U", "iezer", "-d", TEST_DATABASE_NAME, "-q", "-v", "ON_ERROR_STOP=1"], {
    input: readFileSync(migration.file),
    stdio: ["pipe", "ignore", "inherit"],
  });
}
console.log(`[e2e] ${migrations.length} migrations aplicadas.`);

const outbox = path.resolve(backRoot, process.env.MAIL_OUTBOX_FILE ?? ".e2e/outbox.jsonl");
await rm(outbox, { force: true });

const { seed } = await import("./seed.js");
const { prisma } = await import("../../src/lib/prisma.js");

try {
  await seed();
} finally {
  await prisma.$disconnect();
}

// O auth.ts e o Prisma podem deixar timers abertos; o reset termina aqui.
process.exit(0);
