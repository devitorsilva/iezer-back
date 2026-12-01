-- A51: o indicador "Visitantes recentes" conta pela data da primeira visita, que o cadastro rápido não
-- pedia. A partir da correção, visitante sem a data entra com a do cadastro; para os antigos, a data do
-- cadastro no fuso da igreja (createdAt é gravado em UTC). Só preenche o que está vazio.
UPDATE "Person"
SET "firstVisitDate" = (("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date
WHERE "bond" = 'VISITANTE'
  AND "firstVisitDate" IS NULL;
