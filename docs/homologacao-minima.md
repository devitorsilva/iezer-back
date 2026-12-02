# Roteiro mínimo de homologação

Versão enxuta do `docs/homologacao.md`. Cobre só as jornadas que a igreja piloto vai usar no dia a dia, no navegador, com dados fictícios.

**Situação em 30/11/2026:** M1 a M10 percorridos à mão. Falta só o reteste do M10-2 (depende do A69), o A17 (opcional) e a sessão com o pastor (M11). A homologação manual termina aqui: o que vem agora são testes automáticos (veja "Para os testes automáticos", no fim).

| Grupo | O que é | Onde fica |
| --- | --- | --- |
| **A. Navegador** (este roteiro) | Jornadas da piloto, ~70 passos | Aqui |
| **B. Testes automáticos** | Regras e recusas (validações, travas, permissões, estados) e a regressão deste roteiro | Sprint própria do Claude Code, com banco só de testes |
| **C. Adiado** | Recursos que a piloto não usa no começo | Testar antes do go-live ou do primeiro uso real (lista no fim) |

**Marcas:** **[celular]** = conferir também no modo responsivo (375 px). **[pastor]** = entra na sessão com o pastor (M11).

**Situação dos passos:** ✅ passou · ✅* passou com achados de interface (não bloqueiam o passo) · ❌ falhou · ⚠️ inconclusivo · ⏳ pendente.

---

## Histórico

- 30/10: equipe iEzer, criação das igrejas A e B, recusas da Nova igreja, Painel do admin. Achados A1 a A15, R1 e R2 (lote 1).
- 30/10 a 05/11: M1, M2, M3-1 a M3-5; reteste do lote 1; achados A16 a A29 (lote 2).
- 05/11 e 06/11: reteste do lote 2 (menos o A17); M3-6 a M6.
- 12/11 (fora do roteiro guiado): importação com Numbers e receitas pelo Pastor A; preparação do M9-4.
- 19/11, 28/11 e 30/11: M7 a M10. Achados A30 a A75 (lote 3, ainda não enviados).

## Preparação (ambiente manual)

- **Perfis de navegador:** no localhost, o app das igrejas (5173) e o admin (5174) dividem o cookie. Um perfil de navegador por pessoa logada ao mesmo tempo.
- **E-mails:** sem domínio no Resend, convites e códigos aparecem no terminal do back.
- **Dados fictícios:** CPFs válidos `140.220.261-03` e `140.220.262-86` (os dois já em uso); e-mails `@iezer.local`.
- **iPhone de verdade:** o localhost não abre no celular. Os passos [celular] usam o modo responsivo; o teste no iPhone real fica para quando a homologação estiver publicada na Vercel.

---

## M1. Entrada da igreja — Pastor A

| Passo | O que fazer | O que deve acontecer | Situação |
| --- | --- | --- | --- |
| M1-1 | Abrir o link do convite do `hml.pastor.a` [celular] | Igreja Alfa, convidado pela "Equipe iEzer", perfil Pastor na sede | ✅ |
| M1-2 | Tentar a senha vazada `Senha123456789`; depois uma senha boa, marcar os termos e aceitar | A vazada é recusada sem apagar o campo; a boa leva à configuração do 2FA | ✅ |
| M1-3 | Configurar o 2FA e guardar os códigos de recuperação | Código aceito; códigos exibidos; chega ao Painel. Pelo código por e-mail não há códigos de recuperação | ✅ (A24, A25 retestados) |
| M1-4 | Olhar o Painel | Checklist de primeiro acesso e a faixa de admin único | ✅ (A22, A23 retestados) |
| M1-5 | Sair e entrar de novo | Entra no Painel | ✅ |

## M2. Ativar a igreja A — Administrador 1

| Passo | O que fazer | O que deve acontecer | Situação |
| --- | --- | --- | --- |
| M2-1 | Admin › Igrejas › Alfa › Situação › "Marcar como ativa", com motivo | Alfa fica Ativa; sai de "Sem administrador" no Painel (cache de 2 min) | ✅ |

## M3. Organização e equipe da igreja — Pastor A

| Passo | O que fazer | O que deve acontecer | Situação |
| --- | --- | --- | --- |
| M3-1 | Configurações › Organização | Sede e Congregação Alfa Norte; responsável pela conta só leitura | ✅ |
| M3-2 | Usuários › Convidar o Secretário A a partir de uma pessoa nova, pelo cadastro rápido, perfil Secretário na sede | "Cadastrar pessoa" logo abaixo do campo Pessoa; convite pendente; resumo do acesso em linguagem natural | ✅ (A27, A28 retestados) |
| M3-3 | Convidar o Tesoureiro A, perfil Tesoureiro na sede | Convite pendente | ✅ |
| M3-4 | Convidar o Secretário Norte, perfil Secretário **só na Alfa Norte** | O resumo cita só a Alfa Norte | ✅ (A29 retestado) |
| M3-5 | Convidar o pastor de verdade (`hml.pastor@iezer.local`). **Não aceitar** | Convite pendente | ✅ (o convite expirou em 03/11; gerar novo perto do M11) |
| M3-6 | Secretário A, Tesoureiro A e Secretário Norte aceitam | Entram sem 2FA obrigatório; aceitam os termos | ✅* (A30, A34) |

## M4. Pessoas — Secretário A

| Passo | O que fazer | O que deve acontecer | Situação |
| --- | --- | --- | --- |
| M4-1 | Cadastro rápido de um visitante [celular] [pastor] | Pede só o mínimo do vínculo | ✅* (A33, A35) |
| M4-2 | Cadastrar outra pessoa com o mesmo celular | Aviso de possível duplicado, com link; dá para seguir | ✅* (A36, A40) |
| M4-3 | Cadastrar duas pessoas com o CPF `140.220.261-03` | A segunda é bloqueada | ✅ |
| M4-4 | Cadastrar uma criança escolhendo o responsável e marcando o consentimento | Criada e já na família do responsável | ✅* (A37) |
| M4-5 | Lista: busca, atalhos e filtros no Sheet [celular] [pastor] | Cards no celular; filtros na URL; voltar do perfil mantém tudo | ✅ |
| M4-6 | Abrir uma pessoa e passar pelas abas [celular] [pastor] | Sem Contribuições nem Acesso para o Secretário | ✅ |
| M4-7 | Editar Contato e endereço com CEP | Preenche rua, bairro, cidade e UF; salva só a seção | ✅* (A38) |
| M4-8 | Pessoa com cadastro incompleto | Aviso "Cadastro incompleto"; a ação abre a seção que falta | ✅ |

## M5. Família e parentes — Secretário A

| Passo | O que fazer | O que deve acontecer | Situação |
| --- | --- | --- | --- |
| M5-1 | Pessoas › Famílias: buscar pelo nome de um membro e abrir a família [celular] [pastor] | Estrela no contato principal; relações em texto | ✅* (A42) |
| M5-2 | "Adicionar pessoa" com um nome que não existe › "Cadastrar nova pessoa" | Cadastro rápido com o nome e o papel; "Usar o endereço do domicílio" marcado | ✅* (A39, A41) |
| M5-3 | "Atualizar endereço" | Muda só os membros marcados | ✅ |
| M5-4 | Remover o contato principal | A estrela vai para o próximo adulto | ✅ |
| M5-5 | Na ficha de um adulto: "Cadastrar filho" | Criança no domicílio e ligada como filho | ✅* (A43, decisão de produto) |
| M5-6 | "Adicionar parente": a mãe do adulto, que mora em outro domicílio | Aparece "mãe de…" com link para a ficha | ✅* (A44) |
| M5-7 | Abrir a ficha do neto | Avó e irmãos aparecem em texto [pastor] | ❌ (A45) |
| M5-8 | Remover o responsável do menor da família | Recusado: o menor ficaria sem responsável | ✅* (A46) |

## M6. Ciclo de vida e Painel — Secretário A

| Passo | O que fazer | O que deve acontecer | Situação |
| --- | --- | --- | --- |
| M6-1 | ⋯ "Promover vínculo": o visitante do M4-1 até membro [pastor] | Pede só o que falta; evento na linha do tempo | ✅* (A47, A48, A49) |
| M6-2 | "Registrar acompanhamento" pela linha da lista [celular] | Entra na linha do tempo | ✅* (A50) |
| M6-3 | Painel: indicadores da jornada [pastor] | Contadores batem; clicar abre Pessoas filtrada | ❌ no cartão Visitantes recentes (A51); os outros ✅ |

## M7. Importação — Secretário A

| Passo | O que fazer | O que deve acontecer | Situação |
| --- | --- | --- | --- |
| M7-1 | Pessoas › Importar › baixar o modelo [pastor] | `.xlsx` com as listas suspensas | ✅ |
| M7-2 | Preencher: uma linha certa, uma com data inválida, uma duplicada e um menor sem responsável | Listas suspensas funcionam | ✅ (Numbers) |
| M7-3 | Enviar | Prévia com cada caso explicado; nada gravado ainda | ✅ |
| M7-4 | "Atualizar" o duplicado, marcar a declaração e confirmar [pastor] | Relatório; o CSV baixa | ✅* (A53, A54, A55) |
| M7-5 | Repetir com outro editor, exportando em `.xlsx` | Prévia funciona | ✅* Numbers e Google Planilhas, incluindo menor com responsável pelo nome (A56 a A59). Excel não testado; editor da piloto desconhecido |

## M8. Financeiro — Tesoureiro A

| Passo | O que fazer | O que deve acontecer | Situação |
| --- | --- | --- | --- |
| M8-1 | Contas a Receber › nova receita com a pessoa pelo PersonPicker | Busca no servidor; salva | ✅* (A60, A61, A62) |
| M8-2 | "Baixar" a receita | Situação muda | ✅* (A63, A64) |
| M8-3 | Abrir a pessoa › aba Contribuições | O lançamento aparece | ✅ |

## M9. Quem vê o quê

Privacidade: qualquer falha aqui **bloqueia**.

| Passo | Perfil | O que fazer | O que deve acontecer | Situação |
| --- | --- | --- | --- | --- |
| M9-1 | Tesoureiro A | Pessoas e Famílias | Vê, sem cadastrar, editar, ciclo de vida nem Importar | ✅ |
| M9-2 | Tesoureiro A | Digitar `/app/configuracoes/usuarios` | Tela de sem permissão; nenhuma chamada de dados | ✅* (A65) |
| M9-3 | Secretário A | Menu e perfil da pessoa | Sem Financeiro, sem aba Contribuições, sem Configurações › Usuários e Perfis | ✅ |
| M9-4 | Secretário A | Pessoa da Alfa Norte no domicílio da sede, ligada como filho de um adulto da sede; copiar a URL de uma pessoa da sede | — | ✅ (feito com o Visitante Um, filho de Ana e Carlos) |
| M9-5 | Secretário Norte | Seletor e lista de Pessoas | Só a Alfa Norte; pessoas da sede não aparecem nem no PersonPicker | ✅ |
| M9-6 | Secretário Norte | Colar a URL da pessoa da sede | "Não encontrado", sem nenhum dado | ✅ no back (404, sem dados); ❌ no front (A66) |
| M9-7 | Secretário Norte | Ficha do Visitante Um › Família e Parentes; página da família | Pessoas da sede só com nome; sem contato, endereço nem link; sem ações de escrita na família da sede | ❌ **bloqueia** (A67, A68) |

## M10. Usuários e suporte — Pastor A e equipe

| Passo | Perfil | O que fazer | O que deve acontecer | Situação |
| --- | --- | --- | --- | --- |
| M10-1 | Pastor A | Desativar o Secretário A com ele logado; reativar | Ele cai no próximo clique; depois volta a entrar | ✅ |
| M10-2 | Pastor A | Perfis › tirar "Gerenciar perfis" do perfil Pastor (só ele é admin ativo) | Bloqueado: a igreja ficaria sem admin | ⚠️ inconclusivo: o perfil não salva nenhuma mudança (A69, A70). Retestar depois do A69 |
| M10-3 | Suporte | Igreja A › Pedidos de acesso › "Pedir acesso" só leitura, escopo Pessoas, com chamado | Pendente; aparece para o Pastor A | ✅* (A71, A72; feito com o `hml.implantacao` com papel Suporte temporário) |
| M10-4 | Pastor A | Configurações › Acesso do suporte › Aprovar [pastor] | Acesso ativo, com a faixa | ✅ |
| M10-5 | Suporte | "Abrir no modo suporte" e navegar em Pessoas | Faixa fixa; sem criar nem editar; sem Financeiro; sem notas pastorais | ❌ **bloqueia** (A73: contribuições visíveis) |
| M10-6 | Pastor A | "Revogar"; depois Auditoria filtrada por "Suporte iEzer" | O atendente perde o acesso no próximo clique; as leituras aparecem com o nome da tela | ✅* (A74, A75) |

## M11. Sessão com o pastor ⏳

Antes, deixe pronto: banco só de homologação; A45, A51, A53 e os bloqueantes (A67, A68, A69, A73) resolvidos; pessoas cadastradas (M4), família montada (M5), um visitante para promover, a planilha do M7, um pedido de acesso pendente do Suporte e um link novo do convite do M3-5.

| Ordem | O que ele faz | Origem |
| --- | --- | --- |
| 1 | Abre o convite no celular dele, cria a senha e configura o 2FA | M1 (no Painel, sem a faixa de admin único) |
| 2 | Pessoas: busca, atalhos e um cadastro rápido | M4-1, M4-5 |
| 3 | Abre uma pessoa e uma família | M4-6, M5-1, M5-7 |
| 4 | Promove o visitante e olha os indicadores | M6-1, M6-3 |
| 5 | Baixa o modelo, preenche umas linhas e importa | M7-1, M7-4 |
| 6 | Desativa e reativa o Secretário A | M10-1 |
| 7 | Aprova o pedido de acesso do suporte | M10-4 |

---

## Para os testes automáticos

A homologação manual de M1 a M10 **não deve ser refeita à mão**. O que já passou entra como teste de **regressão** automático (para não quebrar de novo), e não como tarefa pendente.

**Prioridade:**
1. Reproduzir em teste os bloqueantes **A67, A68, A69 e A73**, corrigir e deixar o teste passando.
2. Corrigir e cobrir com teste **A45, A51 e A53** (estão na sessão com o pastor ou mexem em dados em lote).
3. Retestar o **M10-2** (regra "a igreja não pode ficar sem admin") depois do A69.
4. Regressão das jornadas M1 a M10, com uma camada de API por perfil (permissões, escopo de organização, modo suporte) e uma de interface.
5. O restante do lote 3, por gravidade.

**Sugestões para a base de testes:** banco só de testes com seed determinístico (dados abaixo); segredos TOTP fixos; adaptador de e-mail de teste; um contexto de navegador por usuário; as planilhas exportadas do Numbers e do Google como arquivos fixos.

**Continua manual:** revisão visual (layout, textos, carregamentos, responsivo; os testes podem gerar screenshots para revisão), iPhone real na Vercel, planilha feita no Excel (se a piloto usar), decisões de produto e a sessão com o pastor.

### Dados de teste (base para o seed)

- **Equipe iEzer:** `admin@iezer.local` (Administrador), `hml.admin2` (Administrador), `hml.suporte` (Suporte), `hml.implantacao` (Implantação), todos com app autenticador.
- **Igreja A** "Igreja Homologação Alfa" (CNPJ 14.022.026/0001-45), **Ativa**, sede + Congregação Alfa Norte. Usuários: `hml.pastor.a` (Pastor, sede, 2FA por e-mail), `hml.secretario.a` (Secretário, sede), `hml.tesoureiro.a` (Tesoureiro, sede), `hml.secretario.norte` (Secretário, só Alfa Norte), `hml.pastor@iezer.local` (Pastor, sede, convite pendente).
- **Igreja B** "Igreja Homologação Beta" (CNPJ 14.022.027/0001-90), em Implantação, convite do `hml.pastor.b` pendente.

| Pessoa | Organização | Detalhe |
| --- | --- | --- |
| Família Souza (Praça da Sé, 100) | Sede | Carlos Souza (Membro, Cônjuge), Ana Souza ★ (Membro, Cônjuge), Pedro Souza (22, Congregado, filho de Ana e Carlos), Lia Souza (10, Congregado, filha de Ana e Carlos, responsável Carlos), Téo Souza (6, Visitante, filho só de Ana), Rita Lima (Outro, Visitante), Visitante Um (da **Alfa Norte**, filho de Ana e Carlos) |
| Helena Souza | Sede, sem família | Visitante, mãe do Carlos (Parentes) |
| Família HML (Av. Paulista, 1000) | Sede | Tesoureiro HML ★ (Responsável), Criança Teste (8), Importado Criança (9, consentimento pela planilha) |
| Pastor A | Sede | Membro com cadastro **incompleto** (sem forma e data de admissão) |
| Visitante Sede | Sede | Promovido a Membro |
| Duplicado Teste | Sede | Visitante, mesmo celular do Tesoureiro HML |
| Importado Duplicado | Sede | CPF `140.220.261-03` |
| Importado Certo, Importado Google | Sede | Visitante; Novo convertido incompleto com CPF `140.220.262-86` |
| Receitas | Sede | Dízimo R$ 100 do Carlos (venc. 19/11, recebida), Dízimo R$ 300 do Importado Certo, Oferta R$ 200 do Importado Duplicado (venc. 12/11, recebida) |

---

## Grupo C: adiado

Testar antes do go-live ou na primeira vez que for usado de verdade:

- Login com Google (1.2-7 a 9);
- Minha conta da igreja: troca de e-mail e de senha (1.3);
- Perfis personalizados: duplicar e prévia (1.6);
- Criar e desativar congregação (1.4-2 a 5);
- Auditoria da igreja: filtros e exportação (1.15);
- Avisos em massa (1.17, 2.9);
- Igreja suspensa, troca do responsável e fim de contrato (1.18 a 1.20, 2.6-6 em diante, 2.7, 2.10);
- Pedidos com escrita e emergência (2.8-7 em diante);
- Auditoria interna e Histórico da igreja (2.11);
- E-mail rejeitado pelo webhook (2.12) e sessão ociosa da equipe (2.1-12).

## Achados

Gravidade: **bloqueia**, **incomoda**, **cosmético**, **sugestão**, **decisão de produto**.

### Lotes 1 e 2 (enviados e retestados)

| ID | App | Tela | Achado | Gravidade | Situação |
| --- | --- | --- | --- | --- | --- |
| A1 | admin | Diálogos de confirmação | "Cancelar" e "Cancelar convite" se confundem | cosmético | ✅ retestado |
| A2 | admin | Configurar app autenticador | Pede a senha de novo logo depois de digitá-la | incomoda | ✅ retestado |
| A3 | admin | Login | Equipe desativada vê "fale com o administrador da sua igreja" | incomoda | ✅ retestado |
| A4 | back | Alertas de conta | Texto e assinatura das igrejas para conta da equipe | incomoda | ✅ retestado |
| A5 | admin | Bloqueio de login | Manda usar "Esqueci minha senha", que não existe no admin | incomoda | ✅ retestado (ver A71) |
| A6 | admin | Equipe › convite | "Copiar link novo" → "Gerar novo link" | cosmético | ✅ retestado |
| A7 | admin | Ações assíncronas e Sair | Sem retorno imediato no clique | incomoda | ✅ retestado |
| A8 | admin | Tela sem o papel | 403 aparece como "falha na conexão" | incomoda | ✅ retestado |
| A9 | back | Mudar papéis | Transação expirou (intermitente) | bloqueia (a confirmar) | ✅ retestado |
| A10 | admin | Erros | Erro técnico do Prisma em inglês na tela | incomoda | ✅ retestado |
| A11 | admin | Trocar senha | Campo "Senha" em vez de "Nova senha" | cosmético | ✅ retestado |
| A12 | admin | Sessão caída | Telas em cache continuam abrindo | incomoda | ✅ retestado |
| A13 | admin | Formulários longos | Não rola até o campo com erro | cosmético | ✅ retestado (reapareceu no Pedir acesso: A72) |
| A14 | admin | Página da igreja | "0 congregação(ões)" | cosmético | ✅ retestado |
| A15 | admin | Listas com busca | Sem indicação de carregamento na busca | incomoda | ✅ retestado |
| R1 | back | Login da equipe | E-mail só em dispositivo ou local novo | requisito | ✅ retestado |
| R2 | back | Contatos da conta | E-mail da equipe não pode ser responsável nem encarregado de LGPD | requisito | ✅ retestado |
| A16 | os dois | Botões com carregamento | Texto parado em vez do gerúndio | cosmético | ✅ retestado |
| A17 | back | E-mail de bloqueio ao membro da equipe | "Espere 15 minutos" errado da segunda série em diante | cosmético | ⏳ reteste opcional |
| A18 | admin | Contatos da conta e troca do responsável | Erro de e-mail da equipe (R2) no topo do diálogo, não no campo | cosmético | ✅ retestado |
| A19 | admin | Nova igreja | Com mais de um problema, só o primeiro é apontado | cosmético | ✅ retestado |
| A20 | os dois | Trocar senha | "Confirme a senha" → "Confirme a nova senha" | cosmético | ✅ retestado |
| A21 | os dois | "Gerar novo link" | Abre como "Gerando link" e depois troca título, texto e layout | cosmético | ✅ retestado |
| A22 | igrejas | Painel | Blocos com dados fictícios | bloqueia | ✅ retestado |
| A23 | igrejas | Painel › Primeiros passos | "Importar a planilha (em breve)" ignora a importação | incomoda | ✅ retestado |
| A24 | igrejas | Verificação em duas etapas | Diz "Enviamos um código", mas o código só sai no clique | incomoda | ✅ retestado |
| A25 | igrejas | Verificação em duas etapas | Oferece app e códigos de recuperação a quem só tem o e-mail | incomoda | ✅ retestado |
| A26 | os dois | Diálogos com gravação | Campos, "Cancelar" e X ativos durante o envio | incomoda | ✅ retestado (ver A56) |
| A27 | igrejas | Usuários › Dar acesso | Carregamento termina e o modal volta ao início antes do link | incomoda | ✅ retestado |
| A28 | igrejas | Cadastro de pessoa | Celular sem o 9 recusado com motivo errado | cosmético | ✅ retestado (ver A33) |
| A29 | igrejas | Usuários › listas | Perfil sem a organização | incomoda | ✅ retestado |

### Lote 3 (ainda não enviado)

| ID | App | Tela | Passo | Achado | Gravidade |
| --- | --- | --- | --- | --- | --- |
| A30 | igrejas | Aceite do convite | M3-6 | Perfil aparece como "Igreja Homologação Alfa: Secretário", sem o "(sede)" da lista de Usuários | cosmético |
| A31 | os dois | Todas as telas | vários | Requisições de 4 a 12 s (`me` 12,5 s, `pessoas` 9,5 s, `duplicados` 7,7 s), intermitente. Investigar o ambiente (conexão do back com o Supabase) antes da sessão com o pastor | incomoda |
| A32 | admin | Nova igreja e contatos da conta | — | Checar o e-mail da equipe (R2) quando o campo perde o foco, e não só no envio | sugestão |
| A33 | igrejas | Cadastrar pessoa | M4 | Celular inválido validado só no back: o erro aparece depois do 400 e nunca junto com os outros. Validar no front com a mesma regra (de preferência compartilhada) | incomoda |
| A34 | igrejas | Aceite do convite | M3-6 | Depois de "Criar acesso e entrar", o botão volta ao normal e a tela fica parada até o app abrir. Manter "Entrando…" até o fim | incomoda |
| A35 | igrejas | Cadastrar pessoa | M4-1 | Para Visitante, o Celular tem `*`, mas salva só com o e-mail | cosmético |
| A36 | igrejas | Cadastrar pessoa | M4-2 | Aviso de possível duplicado no fim do modal, fora da vista. Mostrar abaixo do campo que deu a coincidência, ou rolar até ele | incomoda |
| A37 | igrejas | Cadastrar pessoa › Responsável | M4-4 | [celular] Ao escolher o responsável, a parte de baixo do modal cresce e deixa um espaço vazio grande | cosmético |
| A38 | igrejas | Ficha › Contato e endereço; Promover vínculo | M4-7, M6-1 | Depois de salvar, o botão sai do "Salvando" e o modal fica parado até fechar sozinho. Mesmo padrão do A34: manter o carregamento até o fim e revisar os outros formulários | incomoda |
| A39 | igrejas | Cadastrar pessoa (rodapé) | M5 | No envio, o botão principal alarga e empurra os outros; o Cancelar encosta na borda. Reservar a largura | cosmético |
| A40 | igrejas | Cadastrar pessoa | M5 | Depois de salvar, o aviso de duplicado pisca antes de fechar (a checagem roda de novo e acha a pessoa recém-criada) | incomoda |
| A41 | igrejas | Família › Adicionar à família | M5-2 | A lista da busca cobre o campo de papel, e "Cadastrar nova pessoa" abre com o papel padrão (Filho), sem escolha | incomoda |
| A42 | igrejas | Família (cabeçalho) | M5-1 | [celular] Os três botões quebram em duas linhas com larguras desiguais | cosmético |
| A43 | igrejas | Ficha › Cadastrar filho | M5-5 | **Decisão:** com cônjuge no domicílio, perguntar "Filho também de [cônjuge]?", marcado por padrão. Hoje o filho fica só de quem cadastrou | decisão de produto |
| A44 | igrejas | Ficha › Parentes | M5-6 | Relação no neutro ("Pai ou mãe"). Usar o sexo da ficha ("mãe", "avó"), e o neutro só sem esse dado. Na tabela da Família isso já acontece | cosmético |
| A45 | igrejas | Ficha › Parentes | M5-7 | Parentes derivados não aparecem: a mãe do Carlos não aparece como avó na ficha da Lia (nem os netos na da Helena) e a Lia não mostra irmãos. **Antes da sessão com o pastor** | incomoda |
| A46 | os dois | Família › Remover da família | M5-8 | A filiação é calculada pelos papéis no domicílio: ao remover o Carlos, os filhos viram "filho(a) de Ana" e ele some de Parentes. Decidir no PRD: filiação como ligação própria, independente do domicílio | incomoda (antes da piloto) |
| A47 | igrejas | Promover vínculo / Vida na igreja | M6-1 | Admissão por "Profissão de fé e batismo" deixa Batismo = "Não". Marcar o batismo quando a forma de admissão o inclui | incomoda |
| A48 | igrejas | Promover vínculo › Histórico | M6-1 | A observação digitada no Promover não aparece no Histórico nem em Observações | incomoda |
| A49 | igrejas | Promover vínculo | M6-1 | **Decisão:** "Promover" só oferece estágios acima do atual. Voltar só por "Corrigir vínculo", com motivo obrigatório, registrado como "Correção" (pode ser restrito ao Pastor) | decisão de produto |
| A50 | igrejas | Ficha › Histórico | M6-2 | Título repete a palavra: "Acompanhamento registrado, Acompanhamento" | cosmético |
| A51 | igrejas | Painel › Visitantes recentes | M6-3 | Conta pela data da primeira visita, que o cadastro rápido não preenche: 0 com 5 visitantes do dia. Preencher com a data do cadastro por padrão (editável). **Antes da sessão com o pastor** | incomoda |
| A53 | igrejas | Importar › Já cadastradas | M7-4 | "Atualizar" sobrescreve campos preenchidos, inclusive o **nome** ("CPF Um" virou "Importado Duplicado") e o WhatsApp, sem mostrar antes. **Decisão:** prévia campo a campo; por padrão só preencher o vazio; listar conflitos para escolher | incomoda (antes da piloto) |
| A54 | igrejas | Ficha › Histórico | M7 | Celular, CPF e CEP crus (`5571999999901`, `14022026103`, `01310100`), sem máscara | cosmético |
| A55 | igrejas | Ficha › Histórico | M7 | O evento da importação traz os números do lote inteiro e as mudanças da pessoa ficam num evento "Edição" separado. Um evento só, "Criada/Atualizada pela importação de *arquivo*", com os campos | cosmético |
| A56 | igrejas | Importar › confirmação | M7-5 | Durante o "Importando", a declaração e as escolhas Pular/Atualizar continuam ativas. Travar tudo (regra do A26) | incomoda |
| A57 | igrejas | Família (tabela) | M7-5 | Quem tem "Como prefere ser chamado" aparece só pelo apelido. Nas listas, nome completo com apelido secundário | cosmético |
| A58 | igrejas | Ficha › Histórico | M7-5 | Campos técnicos (`personId`, `givenByPersonId`). Esconder IDs e mostrar "Dado por: Tesoureiro HML" com link | incomoda |
| A59 | igrejas | Ficha › Histórico | M7-5 | UF "Sp" no evento de Criação. Conferir se o endereço está gravado "SP" | cosmético |
| A60 | igrejas | Financeiro (cartões) | M8-1 | "Sem dado no mes anterior": falta o acento | cosmético |
| A61 | igrejas | Nova conta a receber | M8-1 | Vencimento obrigatório sem `*` e vazio; erro só num toast que some. Marcar, sugerir hoje, erro abaixo do campo (validado no front) | incomoda |
| A62 | igrejas | Contas a Receber (lista) | M8-1 | A receita nova só aparece atualizando a página | incomoda |
| A63 | igrejas | Contas a Receber (lista) | M8-2 | A lista mostra o vencimento um dia antes do gravado (fuso). Risco de cair no mês errado. Procurar o padrão em Contas a Pagar e no Painel | incomoda (antes da piloto) |
| A64 | igrejas | Contas a Receber (cartões) | M8-2 | "Total recebido" = R$ 400 com R$ 600 recebidos: a Oferta de R$ 200 (12/11) fica de fora. Causa não identificada. O Editar deixa pôr "Recebida" sem data de recebimento, e essa data não aparece. Conferir o Painel | incomoda (vira bloqueia se o cálculo estiver errado) |
| A65 | igrejas | Telas de sem permissão | M9-2, M9-3 | Sem caminho de volta; a do Financeiro nem sempre nomeia a permissão; no modo suporte, não deve dizer "fale com o administrador da sua igreja" | cosmético |
| A66 | igrejas | Ficha da pessoa | M9-6 | Com 404, fica presa no skeleton e repete a chamada (retry em 4xx). Não repetir 4xx; mostrar "Pessoa não encontrada". O back está certo | incomoda |
| A67 | igrejas | Família vista por outra organização | M9-7 | O Secretário Norte vê das pessoas da sede idade (inclusive de crianças), vínculo, papel e relações. Só o nome deveria aparecer (decidir no PRD papel e relação). "Sem endereço do domicílio" sugere que não existe | **bloqueia** |
| A68 | os dois | Família de outra organização | M9-7 | O Secretário Norte vê Adicionar pessoa, Atualizar endereço e Renomear numa família da sede, e o **back aceitou o Renomear**. Sem escopo na organização da família: só ver e mexer no próprio membro, checado no back; revisar as outras rotas de família | **bloqueia** |
| A69 | os dois | Perfis de acesso | M10-2 | "Permissão desconhecida: agenda.*" no Resumo, e o perfil Pastor **não salva nenhuma mudança** (PATCH 400, mesmo erro para qualquer alteração). Hipótese: banco compartilhado com a branch do módulo Agenda. Alinhar o catálogo, não mostrar chaves técnicas, preservar permissões desconhecidas ao salvar | **bloqueia** |
| A70 | igrejas | Perfis de acesso › Salvar | M10-2 | Com 400, nada aparece na tela. Mostrar a mensagem do back, de preferência junto da permissão | incomoda |
| A71 | admin | Equipe / Login | M10-3 | Quem é da equipe e esquece a senha não tem saída: sem "Esqueci minha senha" e sem o Administrador poder redefinir a senha de outro membro. Link de redefinição gerado pelo Administrador, exigindo o autenticador, com registro na Auditoria interna | incomoda (antes de produção) |
| A72 | admin | Pedir acesso | M10-3 | "Escolha ao menos um módulo" no fim do modal, fora da vista. Mostrar abaixo do grupo e rolar até ele; conferir o A13 em todos os modais | cosmético |
| A73 | os dois | Modo suporte › Ficha › Contribuições | M10-5 | Com escopo só Pessoas, o suporte vê as contribuições ("ver contribuições" está no grupo Pessoas). Contribuições só com escopo Financeiro, checado no back; confirmar que notas pastorais ficam fora de qualquer escopo | **bloqueia** |
| A74 | igrejas | Auditoria | M10-6 | Algumas linhas mostram o endereço técnico da API. Mostrar só o nome da tela; endereço na exportação | cosmético |
| A75 | back | Auditoria | M10-6 | Tentativas negadas do suporte não são registradas. Registrar as negativas do modo suporte | sugestão |

A52 foi retirado (leitura errada durante o teste).

### Pendências fora do roteiro

- Banco só de testes e banco só de homologação, separados do de desenvolvimento.
- Investigar a lentidão (A31).
- Back sem intervalo mínimo entre envios do código por e-mail (só 5 a cada 15 min por IP).
- Perguntar à piloto qual editor de planilha usa.
- Tirar o papel Suporte do `hml.implantacao` (dado temporariamente no M10-3).
