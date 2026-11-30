import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

// Ordem em que as migrations foram aplicadas no banco real (`_prisma_migrations.started_at`). Três
// grupos do mesmo dia não seguem a ordem alfabética (ex.: 20261010_convites depende de
// 20261010_permissoes), então `prisma migrate deploy` num banco vazio falha. Migrations que não estão
// nesta lista (as novas) entram depois, em ordem alfabética.
export const APPLIED_ORDER = [
  "20260801_baseline",
  "20261009_acesso_base",
  "20261010_permissoes",
  "20261010_pessoas",
  "20261010_convites",
  "20261013_ciclo_vida",
  "20261013_trilha_auditoria",
  "20261013_seguranca",
  "20261014_suporte",
  "20261014_equipe",
  "20261015_igreja_situacao",
  "20261027_familia_contato_principal",
  "20261028_parentesco",
  "20261029_documentos_conta",
  "20261029_pedidos_acesso",
  "20261030_email_eventos",
  "20261031_avisos",
  "20261101_encerramento",
];

export function migrationFiles(migrationsDir: string) {
  const present = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(migrationsDir, entry.name, "migration.sql")))
    .map((entry) => entry.name);

  const known = APPLIED_ORDER.filter((name) => present.includes(name));
  const added = present.filter((name) => !APPLIED_ORDER.includes(name)).sort();

  return [...known, ...added].map((name) => ({ name, file: path.join(migrationsDir, name, "migration.sql") }));
}
