-- A49: "Promover" só sobe de estágio; voltar a um estágio anterior é "Corrigir vínculo", com motivo
-- obrigatório, registrado na linha do tempo como correção.
ALTER TYPE "PersonEventType" ADD VALUE 'CORRECAO_VINCULO' AFTER 'PROMOCAO';
