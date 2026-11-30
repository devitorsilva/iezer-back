// Sobe a API para os testes automáticos com o .env.test (porta 3334, banco iezer_test).
// Uso: npm run start:test (o Playwright do iezer-front chama sozinho).
import "./load-env.js";

await import("../../src/server.js");
