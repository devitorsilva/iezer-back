// Trava dos testes automáticos: o banco de verdade (Supabase, sem backup) nunca pode ser recriado
// nem receber dados de teste. Só passa com DATABASE_URL e DIRECT_URL em localhost, no banco iezer_test.
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
export const TEST_DATABASE_NAME = "iezer_test";

function check(name: "DATABASE_URL" | "DIRECT_URL") {
  const value = process.env[name];
  if (!value) throw new Error(`[e2e] ${name} vazia: confira o .env.test.`);

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`[e2e] ${name} não é uma URL válida.`);
  }

  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!LOCAL_HOSTS.has(url.hostname) || database !== TEST_DATABASE_NAME) {
    throw new Error(
      `[e2e] ${name} aponta para ${url.hostname}/${database}. Os testes só rodam em localhost/${TEST_DATABASE_NAME}.`,
    );
  }
}

export function assertTestDatabase() {
  check("DATABASE_URL");
  check("DIRECT_URL");
  if (process.env.NODE_ENV === "production") throw new Error("[e2e] NODE_ENV=production não é permitido nos testes.");
}
