import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { normalizar } from "../lib/helpers";

// ---------- o repositório sozinho monta o banco? ----------
// A resposta era não, e de dois jeitos — ver supabase/instalacao/README.md.
//
// Este arquivo tem duas metades. A primeira roda em qualquer máquina e
// guarda a CLASSIFICAÇÃO: todo .sql do repositório está na ordem de
// instalação ou na lista dos que ficam de fora, com motivo. É o que faz
// um arquivo novo esquecido virar teste vermelho.
//
// A segunda monta o banco de verdade, e só roda quando há um Postgres
// descartável apontado por DATABASE_URL_TESTE.

const SQL = join(import.meta.dirname, "..", "..", "..", "supabase");
const INST = join(SQL, "instalacao");

const linhasDe = (arquivo) =>
  readFileSync(join(INST, arquivo), "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));

const ordem = linhasDe("ordem.txt");
const foraDaInstalacao = linhasDe("nao-instala.txt").map((l) => l.split(":")[0].trim());
const todos = readdirSync(SQL).filter((f) => f.endsWith(".sql"));

describe("todo SQL do repositório está classificado", () => {
  it.each(todos)("%s aparece na ordem ou na lista de fora", (arquivo) => {
    const classificado = ordem.includes(arquivo) || foraDaInstalacao.includes(arquivo);
    expect(
      classificado,
      `"${arquivo}" não está em ordem.txt nem em nao-instala.txt — decida e escreva o motivo`
    ).toBe(true);
  });

  it("nenhum arquivo está nas duas listas", () => {
    const nos_dois = ordem.filter((a) => foraDaInstalacao.includes(a));
    expect(nos_dois).toEqual([]);
  });

  it("todo arquivo da ordem existe mesmo", () => {
    for (const a of ordem) expect(existsSync(join(SQL, a)), `${a} não existe`).toBe(true);
  });

  // Política sem RLS ligada não vale nada — o Postgres nem a consulta.
  it("a RLS é ligada ANTES das políticas", () => {
    expect(ordem.indexOf("rls-ligada.sql")).toBeGreaterThanOrEqual(0);
    expect(ordem.indexOf("rls-ligada.sql")).toBeLessThan(ordem.indexOf("politicas-atuais.sql"));
  });

  // ---------- o retrato não guarda políticas ----------
  // O `esquema-atual.sql` traz tabelas e funções; o
  // `politicas-atuais.sql` é de 01/08 e alcança as onze tabelas que
  // existiam ali. As outras onze nasceram depois, e as políticas delas
  // ficaram nas migrações de cada uma — que a ordem classificava como
  // "histórico, já no retrato". Estavam no retrato as TABELAS.
  //
  // Sem o `politicas-faltantes.sql`, essas onze sobem com RLS ligada e
  // nenhuma política: não vazam nada, e não funcionam.
  it("as políticas que faltam entram, e depois do retrato delas", () => {
    expect(ordem).toContain("politicas-faltantes.sql");
    expect(ordem.indexOf("politicas-faltantes.sql")).toBeGreaterThan(
      ordem.indexOf("politicas-atuais.sql")
    );
  });

  it("e ele cobre as tabelas que o politicas-atuais.sql não alcança", () => {
    const faltantes = readFileSync(join(SQL, "politicas-faltantes.sql"), "utf8");
    const atuais = readFileSync(join(SQL, "politicas-atuais.sql"), "utf8");
    for (const tabela of [
      "atividades",
      "buscas",
      "colecoes",
      "comentarios",
      "curtidas_atividade",
      "erros",
      "metas",
      "midias",
      "obras_notas",
      "perfis_share",
      "seguidores",
    ]) {
      const em = (t) => new RegExp(`on (public\\.)?${tabela}\\b`).test(t);
      expect(
        em(faltantes) || em(atuais),
        `"${tabela}" ficaria com RLS ligada e nenhuma política`
      ).toBe(true);
    }
  });

  // Ele roda de novo sem estourar: `create policy` não tem "if not
  // exists", então cada uma precisa do `drop` antes. Drop SEM create é
  // permitido e significa política SUPERADA — o
  // `grupo-so-com-amigos.sql` derruba a "dono adiciona membros" que o
  // `rodar-tudo.sql` cria, e políticas permissivas somam.
  it("toda política criada tem o seu drop antes", () => {
    const faltantes = readFileSync(join(SQL, "politicas-faltantes.sql"), "utf8");
    const nome = (re) => [...faltantes.matchAll(re)].map((m) => `${m[2]}.${m[1]}`);
    const criadas = nome(/create policy "([^"]+)" on public\.(\w+)/g);
    const derrubadas = new Set(nome(/drop policy if exists "([^"]+)" on public\.(\w+)/g));

    expect(criadas.length).toBeGreaterThan(30);
    for (const c of criadas) {
      expect(
        derrubadas.has(c),
        `"${c}" é criada sem drop antes — o arquivo não roda duas vezes`
      ).toBe(true);
    }
  });

  // ---------- a que NÃO pode voltar ----------
  // O `feed-publico.sql` criou "atividade publica e publica": qualquer
  // pessoa logada via a atividade de qualquer perfil com visibilidade
  // 'publico'. E o padrão de visibilidade virou 'publico', inclusive
  // para quem já tinha conta e nunca mexeu nisso — então a atividade de
  // quem nunca escolheu aparecer ficou legível por estranhos. O
  // `feed-desligado.sql` derrubou a política por isso.
  //
  // Uma versão anterior do `politicas-faltantes.sql` a RECRIAVA, porque
  // foi montada reproduzindo as migrações sem incluir as que DESFAZEM.
  // Uma instalação limpa reabriria o vazamento.
  it("a política do feed público fica derrubada, e não é recriada", () => {
    const faltantes = readFileSync(join(SQL, "politicas-faltantes.sql"), "utf8");
    expect(faltantes).toMatch(
      /drop policy if exists "atividade publica e publica" on public\.atividades/
    );
    expect(
      faltantes,
      "a instalação limpa reabriria o vazamento que o feed-desligado.sql fechou"
    ).not.toMatch(/create policy "atividade publica e publica"/);
  });

  // Toda migração que DESFAZ algo precisa estar honrada em algum lugar
  // da instalação — senão o repositório monta um banco com furo que a
  // produção já fechou. As três conhecidas estão aqui pelo nome.
  it.each([
    ["atividade publica e publica", "atividades", "feed-desligado.sql"],
    ["dono adiciona membros", "grupo_membros", "grupo-so-com-amigos.sql"],
  ])('a política "%s" continua derrubada (de %s, por %s)', (politica, tabela) => {
    const faltantes = readFileSync(join(SQL, "politicas-faltantes.sql"), "utf8");
    expect(faltantes).toContain(`drop policy if exists "${politica}" on public.${tabela};`);
    expect(faltantes).not.toMatch(new RegExp(`create policy "${politica}"`));
  });

  // A superada precisa continuar sendo derrubada: sem isso as duas
  // convivem, e a permissiva mais frouxa vence.
  it("a política de grupo que virou furo é derrubada e não recriada", () => {
    const faltantes = readFileSync(join(SQL, "politicas-faltantes.sql"), "utf8");
    expect(faltantes).toMatch(
      /drop policy if exists "dono adiciona membros" on public\.grupo_membros/
    );
    expect(faltantes).not.toMatch(/create policy "dono adiciona membros"/);
    expect(faltantes).toMatch(/create policy "dono adiciona amigos, ou voce entra"/);
  });

  // E ela roda DEPOIS do rodar-tudo.sql, senão aquele recria a frouxa.
  it("as políticas faltantes entram depois das correções", () => {
    expect(ordem.indexOf("politicas-faltantes.sql")).toBeGreaterThan(
      ordem.indexOf("rodar-tudo.sql")
    );
  });

  // Os dois derrubam coluna de uma migração já concluída: num banco novo
  // não há o que derrubar, e num banco antigo APAGARIAM o conteúdo.
  it.each(["notas-remover-de-obras.sql", "share-remover-do-perfis.sql"])(
    "%s fica fora da instalação",
    (arquivo) => {
      expect(ordem).not.toContain(arquivo);
      expect(foraDaInstalacao).toContain(arquivo);
    }
  );

  it("o prelúdio não entra na ordem: ele é só do teste", () => {
    expect(ordem.some((a) => a.includes("preludio"))).toBe(false);
  });

  it("consentimento e autoria entram depois das políticas antigas e antes da otimização", () => {
    for (const arquivo of ["amizades-consentimento.sql", "notas-vinculo-dono.sql"]) {
      expect(ordem).toContain(arquivo);
      expect(ordem.indexOf(arquivo)).toBeGreaterThan(ordem.indexOf("bloqueio.sql"));
      expect(ordem.indexOf(arquivo)).toBeGreaterThan(ordem.indexOf("notas-no-perfil.sql"));
      expect(ordem.indexOf(arquivo)).toBeLessThan(ordem.indexOf("rls-uma-vez-por-consulta.sql"));
    }
  });

  it("reaplicar o bloqueio não volta a permitir convite já aceito", () => {
    const bloqueio = readFileSync(join(SQL, "bloqueio.sql"), "utf8");
    const convite = bloqueio.match(/create policy "usuario pode convidar"[\s\S]*?;/)?.[0];
    expect(convite).toContain("amizades.status = 'pendente'");
  });
});

// ---------- a instalação de verdade ----------
const URL = process.env.DATABASE_URL_TESTE;
const rodar = (cmd, args) => execFileSync(cmd, args, { encoding: "utf8", stdio: "pipe" });

describe.runIf(URL)("montar o banco do zero", () => {
  it("instala e passa nas provas", () => {
    rodar("psql", [
      URL,
      "-q",
      "-c",
      "drop schema if exists public cascade; create schema public;" +
        "drop schema if exists auth cascade; drop schema if exists storage cascade;" +
        // `interno` guarda os limites de uso, os votos do catálogo e o
        // registro de visita (limites-de-uso.sql e seguintes). Sem o
        // drop, uma segunda execução acharia as tabelas de antes.
        "drop schema if exists vault cascade; drop schema if exists interno cascade;",
    ]);
    rodar(join(INST, "instalar.sh"), [URL]);
    const saida = rodar("psql", [
      URL,
      "-v",
      "ON_ERROR_STOP=1",
      "-q",
      "-f",
      join(INST, "provas.sql"),
    ]);
    expect(saida).toMatch(/todas as provas passaram/);

    // As provas da revisão de segurança: anon, conta contra conta, cache,
    // catálogo, métricas, Storage e a matriz das `security definer`. Ver o
    // cabeçalho do provas-seguranca.sql.
    const seguranca = rodar("psql", [
      URL,
      "-v",
      "ON_ERROR_STOP=1",
      "-q",
      "-f",
      join(INST, "provas-seguranca.sql"),
    ]);
    expect(seguranca).toMatch(/todas as provas de segurança passaram/);

    const provarCache = () => {
      const resultado = rodar("psql", [
        URL,
        "-v",
        "ON_ERROR_STOP=1",
        "-q",
        "-f",
        join(INST, "provas-cache-integridade.sql"),
      ]);
      expect(resultado).toMatch(/todas as provas de integridade do cache passaram/);
    };
    provarCache();

    // A normalização SQL é privada do cache; a função pública antiga
    // não muda. As mesmas entradas precisam produzir a chave do cliente.
    for (const titulo of [
      "  Solo  Leveling!  ",
      "Prōva alternativa!",
      "Ação & edição",
      "Cafe\u0301",
      "A\tB\nC",
      "L'œuvre",
      "Ｌｉｖｒｏ",
      "進撃の巨人",
      "",
      "İSTANBUL",
    ]) {
      const literal = titulo.replaceAll("'", "''");
      const normalizado = rodar("psql", [
        URL,
        "-q",
        "-At",
        "-c",
        `select interno.normalizar_busca_cache('${literal}');`,
      ]).trim();
      expect(normalizado).toBe(normalizar(titulo));
    }

    // Upgrade com uma associação antiga errada: não apaga nem transfere
    // dados. Duas aplicações preservam a linha bruta e recusam sua leitura.
    const executarCache = (texto) =>
      rodar("psql", [URL, "-v", "ON_ERROR_STOP=1", "-q", "-At", "-c", texto]);
    try {
      executarCache(`insert into public.midias (id, tipo, titulo, total, ids_externos)
        values ('e3000000-0000-0000-0000-000000000001', 'anime', 'Upgrade cache', 12, '{}');
        insert into public.buscas (termo,tipo,midias,vezes,em) values
        ('upgrade cache','manga',array['e3000000-0000-0000-0000-000000000001'::uuid],17,'2026-01-01');`);
      const antes = executarCache(
        "select row_to_json(b) from public.buscas b where termo='upgrade cache';"
      );
      for (let vez = 0; vez < 2; vez++) {
        rodar("psql", [
          URL,
          "-v",
          "ON_ERROR_STOP=1",
          "-q",
          "-f",
          join(SQL, "busca-cache-com-integridade.sql"),
        ]);
        expect(
          executarCache("select row_to_json(b) from public.buscas b where termo='upgrade cache';")
        ).toBe(antes);
        expect(
          executarCache(
            "select count(*) from public.busca_em_cache('upgrade cache','manga',99999);"
          ).trim()
        ).toBe("0");
      }
    } finally {
      executarCache(`delete from public.buscas where termo='upgrade cache';
        delete from public.midias where id='e3000000-0000-0000-0000-000000000001';`);
    }

    // ---------- rodar de novo depois do corte não reabre nada ----------
    // Os três arquivos que dão EXECUTE às funções do catálogo, rodados
    // outra vez num banco que já passou pelo catalogo-corte.sql — é o que
    // acontece em produção quando alguém repete um arquivo. As provas
    // (seções 4a e 7) têm de continuar passando: as portas antigas
    // fechadas e as do servidor só com o servidor.
    for (const arquivo of [
      "catalogo-com-fronteira.sql",
      "catalogo-verificado.sql",
      "definer-privilegio-minimo.sql",
    ]) {
      rodar("psql", [URL, "-v", "ON_ERROR_STOP=1", "-q", "-f", join(INST, "..", arquivo)]);
    }
    const deNovo = rodar("psql", [
      URL,
      "-v",
      "ON_ERROR_STOP=1",
      "-q",
      "-f",
      join(INST, "provas-seguranca.sql"),
    ]);
    expect(deNovo).toMatch(/todas as provas de segurança passaram/);
    provarCache();
    rodar("psql", [
      URL,
      "-v",
      "ON_ERROR_STOP=1",
      "-q",
      "-f",
      join(SQL, "busca-cache-com-integridade.sql"),
    ]);
    provarCache();

    // INSERT/UPSERT adversariais, campos imutáveis, bloqueio, notas de
    // outra conta, aceite/desfazer e salvar/apagar legítimos. Reaplica
    // os DOIS patches para provar idempotência, e repete as provas.
    const sql = (texto) => rodar("psql", [URL, "-v", "ON_ERROR_STOP=1", "-q", "-c", texto]);
    const arquivoSql = (arquivo) =>
      rodar("psql", [URL, "-v", "ON_ERROR_STOP=1", "-q", "-f", join(SQL, arquivo)]);
    for (let passagem = 0; passagem < 2; passagem++) {
      if (passagem > 0) {
        arquivoSql("amizades-consentimento.sql");
        arquivoSql("notas-vinculo-dono.sql");
      }
      const consentimento = arquivoSql("instalacao/provas-consentimento-autoria.sql");
      expect(consentimento).toMatch(/todas as provas de consentimento e autoria passaram/);
      expect(
        sql(`select case when not exists (
        select 1 from auth.users where id = 'd1000000-0000-0000-0000-000000000001'
      ) then 'provas-reverteram' else 'FALHOU' end;`)
      ).toContain("provas-reverteram");
    }

    // Simula um banco antigo com uma nota de autoria divergente. Só no
    // banco DESCARTÁVEL: retira a FK nova, prepara duas contas sintéticas
    // e confirma que o arquivo real ABORTA sem apagar/transferir nada.
    // A limpeza é explícita no finally, inclusive se a prova falhar.
    try {
      sql(`begin;
        insert into auth.users (id) values
          ('d3000000-0000-0000-0000-000000000001'),
          ('d3000000-0000-0000-0000-000000000002');
        insert into public.amizades (de, para, status) values (
          'd3000000-0000-0000-0000-000000000001',
          'd3000000-0000-0000-0000-000000000002', 'aceita');
        insert into public.obras (id, user_id, name) values (
          'd4000000-0000-0000-0000-000000000001',
          'd3000000-0000-0000-0000-000000000001', 'Obra do prevoo');
        insert into public.obras_notas (obra_id, user_id, texto) values (
          'd4000000-0000-0000-0000-000000000001',
          'd3000000-0000-0000-0000-000000000001', 'preservar esta nota');
        commit;`);
      const retrato = () =>
        sql(`select jsonb_build_object(
        'amizades', (select jsonb_agg(to_jsonb(a)) from public.amizades a
          where de = 'd3000000-0000-0000-0000-000000000001'),
        'notas', (select jsonb_agg(to_jsonb(n)) from public.obras_notas n
          where obra_id = 'd4000000-0000-0000-0000-000000000001')
      );`);
      const antes = retrato();
      arquivoSql("amizades-consentimento.sql");
      arquivoSql("notas-vinculo-dono.sql");
      expect(retrato()).toBe(antes); // inclusive id, created_at e texto
      sql(`begin;
        alter table public.obras_notas drop constraint obras_notas_obra_dono_fkey;
        update public.obras_notas set user_id = 'd3000000-0000-0000-0000-000000000002'
          where obra_id = 'd4000000-0000-0000-0000-000000000001';
        commit;`);
      expect(() => arquivoSql("notas-vinculo-dono.sql")).toThrow(/DB-2: 1 anotacao/);
      expect(
        sql(`select case when exists (
        select 1 from public.obras_notas
        where obra_id = 'd4000000-0000-0000-0000-000000000001'
          and user_id = 'd3000000-0000-0000-0000-000000000002'
          and texto = 'preservar esta nota'
      ) and not exists (
        select 1 from pg_constraint where conrelid = 'public.obras_notas'::regclass
          and conname = 'obras_notas_obra_dono_fkey'
      ) then 'prevoo-preservou-dados-e-esquema' else 'FALHOU' end;`)
      ).toContain("prevoo-preservou-dados-e-esquema");
    } finally {
      sql(`delete from auth.users where id in (
        'd3000000-0000-0000-0000-000000000001', 'd3000000-0000-0000-0000-000000000002');`);
      arquivoSql("notas-vinculo-dono.sql");
    }
  }, 180_000);
});
