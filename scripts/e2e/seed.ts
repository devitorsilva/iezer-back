// Seed determinístico do banco de testes, conforme docs/homologacao-minima.md › Dados de teste.
// Chamado por reset-db.ts depois das migrations; os dados fixos (IDs, e-mails, senha, segredos TOTP,
// tokens de convite) vêm de personas.json, que os testes do iezer-front também leem.
//
// Estado final:
// - Equipe iEzer: dois Administradores, Suporte e Implantação, todos com app autenticador e termo aceito.
// - Igreja Alfa ATIVA (sede + Congregação Alfa Norte): Pastor A (2FA por e-mail, cadastro incompleto),
//   Secretário A e Tesoureiro A na sede, Secretário Norte só na Alfa Norte; convite pendente do pastor
//   titular; Família Souza, Família HML, Helena (mãe do Carlos), visitante promovido, duplicados e
//   importados; três receitas (duas recebidas).
// - Igreja Beta em IMPLANTACAO (sede + Congregação Beta Sul): convite do Pastor B pendente, para M1 a M3.
import "./load-env.js";
import { readFileSync } from "node:fs";
import type {
  ConsentMethod,
  FamilyRole,
  MaritalStatus,
  PersonBond,
  PersonRelationType,
  Sex,
  TeamRole,
} from "@prisma/client";
import { Prisma } from "@prisma/client";
import { hashPassword, symmetricEncrypt } from "better-auth/crypto";
import { auth } from "../../src/lib/auth.js";
import { addDays, parseCivilDate, yearsAgo } from "../../src/lib/civil-date.js";
import { prisma } from "../../src/lib/prisma.js";
import { TEAM_TERMS_VERSION, TERMS_VERSION } from "../../src/lib/terms.js";
import { normalizeSearchText } from "../../src/lib/text.js";
import { hashToken } from "../../src/lib/tokens.js";
import { seedFactoryProfiles } from "../../src/modules/acesso/perfis/factory.js";
import { seedChurchLists } from "../../src/modules/pessoas/listas/factory.js";
import { CONSENT_TEXT_VERSION } from "../../src/modules/pessoas/pessoas/service.js";
import { assertTestDatabase } from "./guard.js";

type OrgKey = "alfa" | "alfaNorte" | "beta" | "betaSul";
type ProfileKey = "PASTOR" | "SECRETARIO" | "TESOUREIRO";

interface OrgSpec {
  id: string;
  name: string;
  slug: string;
  cnpj?: string;
  status?: "ATIVA" | "IMPLANTACAO";
  parent?: OrgKey;
}

interface TeamSpec {
  userId: string;
  email: string;
  name: string;
  roles: TeamRole[];
  totpSecret: string;
  backupCodes: string[];
}

interface ChurchUserSpec {
  userId: string;
  person: string;
  email: string;
  org: OrgKey;
  profile: ProfileKey;
  // otp = código por e-mail; totp = app autenticador (com totpSecret); sem valor = sem 2FA.
  twoFactor?: "otp" | "totp";
  totpSecret?: string;
  backupCodes?: string[];
}

interface InviteSpec {
  id: string;
  person: string;
  email: string;
  org: OrgKey;
  profile: ProfileKey;
  token: string;
  accountOwner: boolean;
}

interface PersonSpec {
  id: string;
  name: string;
  org: OrgKey;
  bond: PersonBond;
  sex?: Sex;
  birthDate?: string;
  ageYears?: number;
  maritalStatus?: MaritalStatus;
  cpf?: string;
  mobilePhone?: string;
  email?: string;
  // Membro sem forma e data de admissão (ou novo convertido sem data de conversão).
  incomplete?: boolean;
  // Promovido a partir deste vínculo (evento PROMOCAO na linha do tempo).
  promotedFrom?: PersonBond;
  // Menor: consentimento do cadastro dado pelo responsável.
  consent?: { by: string; method: ConsentMethod };
}

interface FamilySpec {
  id: string;
  name: string;
  org: OrgKey;
  address: { postalCode: string; street: string; number: string; district: string; city: string; state: string };
  members: { person: string; role: FamilyRole }[];
}

type RelationSpec =
  | { type: Extract<PersonRelationType, "CONJUGE">; a: string; b: string }
  | { type: Extract<PersonRelationType, "PAI_MAE">; parent: string; child: string };

interface ReceivableSpec {
  id: string;
  description: string;
  source: string;
  category: string;
  person: string;
  amount: string;
  dueDate: string;
  receivedAt?: string;
  // A64: marcada "Recebida" pelo Editar, sem valor nem data da baixa (como no banco de dev).
  receivedByEdit?: boolean;
  org: OrgKey;
}

export interface Personas {
  password: string;
  orgs: Record<OrgKey, OrgSpec>;
  team: Record<string, TeamSpec>;
  church: Record<string, ChurchUserSpec>;
  accountOwner: Partial<Record<OrgKey, string>>;
  invites: Record<string, InviteSpec>;
  people: Record<string, PersonSpec>;
  families: Record<string, FamilySpec>;
  relations: RelationSpec[];
  finance: {
    bankAccount: { id: string; bankName: string; accountName: string; org: OrgKey };
    categories: Record<string, { id: string; name: string; org: OrgKey }>;
    receivables: Record<string, ReceivableSpec>;
  };
}

export const personas: Personas = JSON.parse(readFileSync(new URL("./personas.json", import.meta.url), "utf8"));

// Data de admissão dos membros completos (RF-C04).
const ADMISSION_DATE = parseCivilDate("2015-01-01");
const BOND_SINCE = parseCivilDate("2024-01-01");
const PROMOTED_AT = parseCivilDate("2026-11-06");
// Chave de permissão fora do catálogo deste código (A69).
const FOREIGN_PERMISSION_KEY = "agenda.ver";

const sedeOf = (org: OrgKey): OrgKey => personas.orgs[org].parent ?? org;
const orgId = (org: OrgKey) => personas.orgs[org].id;
const personOf = (key: string) => {
  const person = personas.people[key];
  if (!person) throw new Error(`[e2e] pessoa "${key}" não existe em personas.json`);
  return person;
};

function birthDateOf(person: PersonSpec) {
  if (person.birthDate) return parseCivilDate(person.birthDate);
  // Idade relativa a hoje (o menor continua menor): um mês antes do aniversário de N anos.
  if (person.ageYears !== undefined) return addDays(yearsAgo(person.ageYears), -30);
  return null;
}

async function secrets() {
  const context = await auth.$context;
  return {
    // Mesmo hash do aceite de convite (acesso/convites/service.ts); o context.password.hash passa pelo
    // plugin haveIBeenPwned, que exige um endpoint em andamento.
    hashPassword: (password: string) => hashPassword(password),
    encrypt: (data: string) => symmetricEncrypt({ key: context.secretConfig, data }),
  };
}

type Crypto = Awaited<ReturnType<typeof secrets>>;

async function createLogin(
  crypto: Crypto,
  data: {
    id: string;
    email: string;
    name: string;
    personId?: string;
    terms: boolean;
    twoFactor?: "otp" | "totp";
    totpSecret?: string;
    backupCodes?: string[];
  },
) {
  await prisma.user.create({
    data: {
      id: data.id,
      email: data.email,
      name: data.name,
      emailVerified: true,
      status: "ATIVO",
      personId: data.personId ?? null,
      // Código por e-mail: só a flag, sem linha em TwoFactor (como o plugin faz no enable "otp").
      twoFactorEnabled: Boolean(data.twoFactor),
      ...(data.terms ? { termsVersion: TERMS_VERSION, termsAcceptedAt: new Date() } : {}),
    },
  });

  await prisma.account.create({
    data: {
      userId: data.id,
      accountId: data.id,
      providerId: "credential",
      password: await crypto.hashPassword(personas.password),
    },
  });

  if (data.twoFactor === "totp") {
    if (!data.totpSecret) throw new Error(`[e2e] ${data.email}: 2FA pelo app sem totpSecret.`);
    await prisma.twoFactor.create({
      data: {
        userId: data.id,
        secret: await crypto.encrypt(data.totpSecret),
        backupCodes: await crypto.encrypt(JSON.stringify(data.backupCodes ?? [])),
        verified: true,
      },
    });
  }
}

async function seedOrganizations() {
  const entries = Object.entries(personas.orgs) as [OrgKey, OrgSpec][];

  // A migration 20261009_acesso_base cria uma sede provisória (DEFAULT_ORGANIZATION_ID) para os dados
  // antigos. No banco de testes ela fica vazia e só atrapalharia as listas da equipe.
  await prisma.organization.deleteMany({ where: { id: { notIn: entries.map(([, org]) => org.id) } } });

  // Sedes primeiro, depois as congregações.
  for (const [, org] of entries.sort(([, a], [, b]) => Number(Boolean(a.parent)) - Number(Boolean(b.parent)))) {
    await prisma.organization.create({
      data: {
        id: org.id,
        name: org.name,
        slug: org.slug,
        type: org.parent ? "CONGREGACAO" : "SEDE",
        parentId: org.parent ? orgId(org.parent) : null,
        cnpj: org.cnpj ?? null,
        status: org.status ?? "IMPLANTACAO",
      },
    });
  }

  for (const [key, org] of entries) {
    if (org.parent) continue;
    await prisma.$transaction(async (tx) => {
      await seedFactoryProfiles(tx, orgId(key));
      await seedChurchLists(tx, orgId(key));
    });
  }

  // A69: o banco compartilhado tem chaves de outro catálogo (branch da Agenda) no perfil Pastor. O seed
  // reproduz isso na Alfa para o teste de que o perfil continua salvando e preserva a chave.
  const pastorProfile = await prisma.accessProfile.findUniqueOrThrow({
    where: { organizationId_factoryKey: { organizationId: orgId("alfa"), factoryKey: "PASTOR" } },
    select: { id: true },
  });
  await prisma.accessProfilePermission.create({ data: { profileId: pastorProfile.id, permissionKey: FOREIGN_PERMISSION_KEY } });

  // Na Alfa, o Pastor A já conferiu as congregações (sai do checklist de primeiro acesso).
  await prisma.organization.update({ where: { id: orgId("alfa") }, data: { congregationsReviewedAt: new Date() } });
}

async function profileId(church: OrgKey, factoryKey: ProfileKey) {
  const profile = await prisma.accessProfile.findUniqueOrThrow({
    where: { organizationId_factoryKey: { organizationId: orgId(sedeOf(church)), factoryKey } },
    select: { id: true },
  });
  return profile.id;
}

async function admissionMethodId(church: OrgKey) {
  const item = await prisma.churchListItem.findFirstOrThrow({
    where: { organizationId: orgId(sedeOf(church)), type: "FORMA_ADMISSAO" },
    orderBy: { sortOrder: "asc" },
    select: { id: true },
  });
  return item.id;
}

async function seedPeople() {
  const addressOf = new Map<string, FamilySpec["address"]>();
  for (const family of Object.values(personas.families)) {
    for (const member of family.members) addressOf.set(member.person, family.address);
  }

  for (const [key, person] of Object.entries(personas.people)) {
    const complete = !person.incomplete;
    const member = person.bond === "MEMBRO" && complete;
    await prisma.person.create({
      data: {
        id: person.id,
        organizationId: orgId(person.org),
        name: person.name,
        searchName: normalizeSearchText(person.name),
        sex: person.sex ?? null,
        birthDate: birthDateOf(person),
        maritalStatus: person.maritalStatus ?? null,
        cpf: person.cpf ?? null,
        mobilePhone: person.mobilePhone ?? null,
        mobileIsWhatsapp: Boolean(person.mobilePhone),
        email: person.email ?? null,
        bond: person.bond,
        bondSince: person.promotedFrom ? PROMOTED_AT : BOND_SINCE,
        status: "ATIVO",
        firstVisitDate: person.bond === "VISITANTE" || person.promotedFrom ? parseCivilDate("2026-10-01") : null,
        conversionDate: person.bond === "NOVO_CONVERTIDO" && complete ? parseCivilDate("2026-09-01") : null,
        ...(member ? { admissionMethodId: await admissionMethodId(person.org), admissionDate: ADMISSION_DATE } : {}),
        ...(addressOf.get(key) ?? {}),
      },
    });
  }
}

async function seedTeam(crypto: Crypto) {
  for (const member of Object.values(personas.team)) {
    await createLogin(crypto, { id: member.userId, ...member, twoFactor: "totp", terms: false });
    await prisma.teamMember.create({
      data: {
        userId: member.userId,
        roles: member.roles,
        termsVersion: TEAM_TERMS_VERSION,
        termsAcceptedAt: new Date(),
      },
    });
  }
}

async function seedChurchUsers(crypto: Crypto) {
  for (const user of Object.values(personas.church)) {
    const person = personOf(user.person);
    await createLogin(crypto, {
      id: user.userId,
      email: user.email,
      name: person.name,
      personId: person.id,
      twoFactor: user.twoFactor,
      totpSecret: user.totpSecret,
      backupCodes: user.backupCodes,
      terms: true,
    });
    await prisma.userAssignment.create({
      data: { userId: user.userId, profileId: await profileId(user.org, user.profile), organizationId: orgId(user.org) },
    });
  }

  // Responsável pela conta e encarregado de LGPD.
  for (const [church, userKey] of Object.entries(personas.accountOwner) as [OrgKey, string][]) {
    const user = personas.church[userKey];
    for (const role of ["RESPONSAVEL_CONTA", "ENCARREGADO_LGPD"] as const) {
      await prisma.organizationContact.create({
        data: { organizationId: orgId(church), role, name: personOf(user.person).name, jobTitle: "Pastor", email: user.email },
      });
    }
  }
}

async function seedInvites() {
  const invitedBy = personas.church.pastorA.userId;

  for (const invite of Object.values(personas.invites)) {
    const church = sedeOf(invite.org);
    const person = personOf(invite.person);

    if (invite.accountOwner) {
      await prisma.organizationContact.create({
        data: { organizationId: orgId(church), role: "RESPONSAVEL_CONTA", name: person.name, jobTitle: "Pastor", email: invite.email },
      });
    }

    await prisma.invite.create({
      data: {
        id: invite.id,
        churchId: orgId(church),
        personId: person.id,
        email: invite.email,
        tokenHash: hashToken(invite.token),
        status: "PENDENTE",
        // Convite da igreja que já tem admin parte do Pastor A; o da Beta, da equipe (sem autor).
        invitedByUserId: church === "alfa" ? invitedBy : null,
        // Mais que as 72h normais: o banco de testes pode ficar parado entre uma rodada e outra.
        expiresAt: addDays(new Date(), 30),
        assignments: {
          create: [{ profileId: await profileId(invite.org, invite.profile), organizationId: orgId(invite.org) }],
        },
      },
    });
  }
}

async function seedFamilies() {
  const startedAt = Date.now() - 60 * 60 * 1000;

  for (const family of Object.values(personas.families)) {
    // Contato principal (RF-F08): o primeiro adulto pela ordem de entrada = o primeiro da lista.
    await prisma.family.create({
      data: {
        id: family.id,
        name: family.name,
        organizationId: orgId(family.org),
        primaryContactPersonId: personOf(family.members[0].person).id,
      },
    });

    for (const [index, member] of family.members.entries()) {
      await prisma.familyMember.create({
        data: {
          familyId: family.id,
          personId: personOf(member.person).id,
          role: member.role,
          createdAt: new Date(startedAt + index * 1000),
        },
      });
    }
  }

  // Parentesco: PAI_MAE com personId = pai/mãe; CONJUGE com o par em ordem de id (CHECK COLLATE "C").
  for (const relation of personas.relations) {
    const [personKey, relativeKey] = relation.type === "PAI_MAE" ? [relation.parent, relation.child] : [relation.a, relation.b];
    let [personId, relativeId] = [personOf(personKey).id, personOf(relativeKey).id];
    if (relation.type === "CONJUGE" && Buffer.compare(Buffer.from(personId), Buffer.from(relativeId)) > 0) {
      [personId, relativeId] = [relativeId, personId];
    }
    await prisma.personRelation.create({
      data: { organizationId: orgId(sedeOf(personOf(personKey).org)), personId, relativeId, type: relation.type },
    });
  }
}

async function seedHistory() {
  const secretario = personas.church.secretarioA.userId;

  for (const person of Object.values(personas.people)) {
    // Menor: consentimento do cadastro dado pelo responsável (RF-P09).
    if (person.consent) {
      await prisma.personConsent.create({
        data: {
          organizationId: orgId(person.org),
          personId: person.id,
          purpose: "CADASTRO",
          givenByPersonId: personOf(person.consent.by).id,
          method: person.consent.method,
          textVersion: CONSENT_TEXT_VERSION,
          givenAt: new Date(),
          recordedByUserId: secretario,
        },
      });
    }

    // Promovido (ex.: Visitante Sede → Membro): evento na linha do tempo.
    if (person.promotedFrom) {
      await prisma.personEvent.create({
        data: {
          organizationId: orgId(person.org),
          personId: person.id,
          type: "PROMOCAO",
          date: PROMOTED_AT,
          fromBond: person.promotedFrom,
          toBond: person.bond,
          authorUserId: secretario,
        },
      });
    }
  }
}

async function seedFinance() {
  const { bankAccount, categories, receivables } = personas.finance;

  await prisma.bankAccount.create({
    data: {
      id: bankAccount.id,
      organizationId: orgId(bankAccount.org),
      bankName: bankAccount.bankName,
      accountName: bankAccount.accountName,
      accountType: "CAIXA",
    },
  });

  for (const category of Object.values(categories)) {
    await prisma.category.create({
      data: { id: category.id, organizationId: orgId(category.org), name: category.name, type: "RECEBER" },
    });
  }

  // Vencimento como a API grava (`z.coerce.date()` de "AAAA-MM-DD" = meia-noite UTC), para o A63.
  for (const receivable of Object.values(receivables)) {
    const amount = new Prisma.Decimal(receivable.amount);
    await prisma.receivable.create({
      data: {
        id: receivable.id,
        organizationId: orgId(receivable.org),
        description: receivable.description,
        source: receivable.source,
        personId: personOf(receivable.person).id,
        categoryId: categories[receivable.category].id,
        dueDate: new Date(receivable.dueDate),
        amount,
        ...(receivable.receivedAt
          ? {
              status: "RECEBIDO" as const,
              settledAmount: amount,
              settledAt: new Date(receivable.receivedAt),
              settlementMethod: "Dinheiro",
              settlementBankAccountId: bankAccount.id,
            }
          : receivable.receivedByEdit
            ? { status: "RECEBIDO" as const }
            : { status: "PENDENTE" as const }),
      },
    });
  }
}

export async function seed() {
  assertTestDatabase();
  const crypto = await secrets();

  await seedOrganizations();
  await seedPeople();
  await seedTeam(crypto);
  await seedChurchUsers(crypto);
  await seedInvites();
  await seedFamilies();
  await seedHistory();
  await seedFinance();

  const counts = {
    organizações: await prisma.organization.count(),
    usuários: await prisma.user.count(),
    pessoas: await prisma.person.count(),
    famílias: await prisma.family.count(),
    convites: await prisma.invite.count(),
    receitas: await prisma.receivable.count(),
  };
  console.log("[e2e] seed aplicado:", counts);
}

// `tsx scripts/e2e/seed.ts` roda direto (sem reset), útil para depurar o seed num banco vazio.
if (import.meta.url === `file://${process.argv[1]}`) {
  seed()
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
