// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

// ---------- a revisão de segurança de 23/09/2026, sem banco ----------
// As provas de verdade estão no supabase/instalacao/provas-seguranca.sql,
// que exige um Postgres (ver instalacao-limpa.test.js). Este arquivo
// roda em qualquer máquina e guarda as DECISÕES — as que um arquivo novo,
// ou uma edição distraída, desfaria sem nenhum teste de banco por perto:
//
//   - toda RPC que o app chama está na matriz de privilégios;
//   - as públicas por link continuam públicas (e só elas);
//   - nenhum arquivo da instalação recria a listagem de `buscas` nem a
//     do Storage;
//   - as migrações novas não apagam dado;
//   - `buscas` não ganhou `user_id`.

const RAIZ = join(import.meta.dirname, "..", "..", "..");
const SQL = join(RAIZ, "supabase");
const SRC = join(RAIZ, "app-react", "src");
const ler = (...p) => readFileSync(join(...p), "utf8");

const ordem = ler(SQL, "instalacao", "ordem.txt")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"));

const NOVOS = [
  "limites-de-uso.sql",
  "buscas-so-pela-funcao.sql",
  "catalogo-com-fronteira.sql",
  "catalogo-verificado.sql",
  "catalogo-capa-sem-mangadex.sql",
  "metricas-com-limite.sql",
  "nao-lidas-sem-bloqueado.sql",
  "perfil-sem-login.sql",
  "definer-privilegio-minimo.sql",
  "catalogo-corte.sql",
  "unaccent-fora-do-public.sql",
];
const MIGRACOES = [...NOVOS, "storage-sem-listagem.sql"];

// Tira os comentários `--` para as regras olharem só o SQL que roda: os
// cabeçalhos citam de propósito o que NÃO se faz ("drop table",
// "using (true)"), e isso não pode contar como se fizesse.
const semComentario = (texto) =>
  texto
    .split("\n")
    .map((l) => l.replace(/--.*$/, ""))
    .join("\n");

const matriz = semComentario(ler(SQL, "definer-privilegio-minimo.sql"));
const classeNaMatriz = (nome) => {
  const m = matriz.match(new RegExp(`\\('public\\.${nome}\\([^']*\\)',\\s*'(\\w+)'\\)`));
  return m ? m[1] : null;
};

// As oito que existem para quem NÃO tem conta. Fechar uma delas quebra o
// link público, o perfil por estanty.com.br/<nick> ou o cadastro, e o
// sintoma aparece longe daqui.
const PUBLICAS = [
  "estante_publica",
  "colecao_publica",
  "resumo_publico",
  "aparencia_publica",
  "registrar_visita_share",
  "nick_disponivel",
  "perfil_por_nick",
  "estante_por_nick",
];

// As INVOKER que o app chama: dependem da RLS, e estão num bloco próprio
// do definer-privilegio-minimo.sql (perdem o `anon`, ficam com o logado).
const INVOKER = [
  "contagens_do_feed",
  "resumo_dos_amigos",
  "ultima_obra_de_cada",
  "ranking_mangas_dos_amigos",
];

function arquivosJs(dir) {
  const saida = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) saida.push(...arquivosJs(caminho));
    else if (/\.jsx?$/.test(nome) && !/\.test\.jsx?$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

const fontesDoApp = arquivosJs(SRC).map((f) => readFileSync(f, "utf8"));

const rpcsDoApp = [
  ...new Set(
    fontesDoApp.flatMap((texto) => [...texto.matchAll(/\.rpc\(\s*["'](\w+)["']/g)].map((m) => m[1]))
  ),
].sort();

describe("a ordem de instalação", () => {
  it.each(NOVOS)("%s está na ordem", (arquivo) => {
    expect(ordem).toContain(arquivo);
  });

  // Três deles recriam funções que o bloqueio.sql costura; rodar antes
  // faria o bloqueio.sql recriar as versões antigas por cima.
  it("vêm depois do bloqueio.sql e antes do último passo", () => {
    const bloqueio = ordem.indexOf("bloqueio.sql");
    const ultimo = ordem.indexOf("rls-uma-vez-por-consulta.sql");
    for (const a of NOVOS) {
      expect(ordem.indexOf(a), `${a} fora de lugar`).toBeGreaterThan(bloqueio);
      expect(ordem.indexOf(a), `${a} fora de lugar`).toBeLessThan(ultimo);
    }
  });

  it("o limite de uso vem antes de quem o chama; a matriz, depois de quem recria", () => {
    const i = (a) => ordem.indexOf(a);
    expect(i("limites-de-uso.sql")).toBeLessThan(i("catalogo-com-fronteira.sql"));
    expect(i("limites-de-uso.sql")).toBeLessThan(i("metricas-com-limite.sql"));
    expect(i("definer-privilegio-minimo.sql")).toBeGreaterThan(i("catalogo-com-fronteira.sql"));
    expect(i("definer-privilegio-minimo.sql")).toBeGreaterThan(i("metricas-com-limite.sql"));
  });

  // O verificado usa as regras do fronteira (classe, formato de id,
  // capa) e é classificado pela matriz; o corte vem depois da matriz,
  // porque é ele quem cria o marco que a matriz lê.
  it("o catálogo verificado entre o fronteira e a matriz; o corte depois da matriz", () => {
    const i = (a) => ordem.indexOf(a);
    expect(i("catalogo-verificado.sql")).toBeGreaterThan(i("catalogo-com-fronteira.sql"));
    expect(i("catalogo-verificado.sql")).toBeLessThan(i("definer-privilegio-minimo.sql"));
    expect(i("catalogo-corte.sql")).toBeGreaterThan(i("definer-privilegio-minimo.sql"));
    expect(i("catalogo-corte.sql")).toBeGreaterThan(i("catalogo-verificado.sql"));
  });

  it("a instalação roda as provas de segurança", () => {
    const teste = ler(SRC, "services", "instalacao-limpa.test.js");
    expect(teste).toContain("provas-seguranca.sql");
    const provas = ler(SQL, "instalacao", "provas-seguranca.sql");
    expect(provas.trim().endsWith("rollback;"), "as provas têm de terminar em rollback").toBe(true);
  });
});

describe("a matriz das RPCs", () => {
  it("a leitura das chamadas do app está funcionando", () => {
    expect(rpcsDoApp.length).toBeGreaterThan(20);
    expect(rpcsDoApp).toContain("busca_em_cache");
  });

  // Uma RPC nova sem classificação é a próxima `atividade_visivel_para`:
  // nasce com o EXECUTE que o Supabase dá a todo mundo, e ninguém decidiu.
  it.each(rpcsDoApp)("%s está classificada", (nome) => {
    const classe = classeNaMatriz(nome);
    expect(
      classe !== null || INVOKER.includes(nome),
      `"${nome}" é chamada pelo app e não está no definer-privilegio-minimo.sql — decida quem pode chamá-la`
    ).toBe(true);
  });

  it.each(PUBLICAS)("%s continua aberta ao visitante", (nome) => {
    expect(classeNaMatriz(nome)).toBe("visitante");
  });

  it("só as oito são do visitante", () => {
    const visitantes = [...matriz.matchAll(/\('public\.(\w+)\([^']*\)',\s*'visitante'\)/g)].map(
      (m) => m[1]
    );
    expect(visitantes.sort()).toEqual([...PUBLICAS].sort());
  });

  // As de escrita compartilhada que continuam com o app são só de quem
  // tem conta.
  it.each(["registrar_busca", "marcar_busca", "registrar_visita", "busca_em_cache"])(
    "%s é só de quem tem conta",
    (nome) => {
      expect(classeNaMatriz(nome)).toBe("logado");
    }
  );

  // A escrita do catálogo é do servidor. As duas antigas ficam com o app
  // só até o corte — e a classe é o que impede rodar a matriz de novo de
  // reabri-las.
  it.each(["preparar_consulta_catalogo", "registrar_catalogo_verificado"])(
    "%s é só do servidor",
    (nome) => {
      expect(classeNaMatriz(nome)).toBe("servidor");
    }
  );

  it.each(["vincular_midia", "registrar_total"])("%s só vale até o corte", (nome) => {
    expect(classeNaMatriz(nome)).toBe("ate_o_corte");
  });

  // Uma RPC do app numa classe que o navegador não alcança seria uma
  // tela quebrada no dia do corte (ou já).
  it.each(rpcsDoApp)("%s é alcançável pelo app", (nome) => {
    expect(["servidor", "ate_o_corte", "ninguem"]).not.toContain(classeNaMatriz(nome));
  });

  // Rodar o fechar-anon.sql de novo não pode fechar nenhuma das oito.
  it("o fechar-anon.sql poupa as oito", () => {
    const fechar = semComentario(ler(SQL, "fechar-anon.sql"));
    const lista = fechar.match(/precisam_do_visitante text\[\] := array\[([\s\S]*?)\]/);
    expect(lista).toBeTruthy();
    for (const nome of PUBLICAS) expect(lista[1], `${nome} ficaria fechada`).toContain(`'${nome}'`);
  });

  // search_path vazio em toda definer criada pelas migrações novas.
  it("toda security definer nova tem search_path vazio", () => {
    for (const a of MIGRACOES) {
      const texto = semComentario(ler(SQL, a));
      const funcoes = texto.split(/create or replace function/i).slice(1);
      for (const f of funcoes) {
        if (!/security definer/i.test(f.split("$function$")[0])) continue;
        const nome = f.match(/^\s*([\w.]+)/)[1];
        expect(f.split("$function$")[0], `${a}: ${nome} sem search_path vazio`).toMatch(
          /set search_path = ''/
        );
      }
    }
  });
});

describe("o catálogo só se escreve pelo servidor", () => {
  // O app do repositório não chama mais as duas portas antigas: depois
  // do corte elas respondem "permission denied", e a obra salvaria sem
  // vínculo sem ninguém saber por quê.
  it("o app não chama vincular_midia nem registrar_total", () => {
    expect(rpcsDoApp).not.toContain("vincular_midia");
    expect(rpcsDoApp).not.toContain("registrar_total");
  });

  it("o app chama a Edge Function, que existe e tem botão de publicar", () => {
    const chamadas = fontesDoApp.filter((t) =>
      /functions\.invoke\(\s*["']catalogo-verificado["']/.test(t)
    );
    expect(chamadas.length).toBe(1);
    expect(statSync(join(SQL, "functions", "catalogo-verificado", "index.ts")).isFile()).toBe(true);
    const fluxo = ler(RAIZ, ".github", "workflows", "publicar-funcoes.yml");
    expect(fluxo).toMatch(/^\s*- catalogo-verificado\s*$/m);
  });

  // A chave que abre o banco mora no servidor. Nada do app a menciona.
  it("nenhum arquivo do app fala em service_role ou chave secreta", () => {
    for (const texto of fontesDoApp) {
      expect(texto).not.toMatch(/service_role|SERVICE_ROLE|sb_secret_/);
    }
  });

  // Rodar de novo um arquivo que dá EXECUTE às duas antigas não pode
  // reabri-las depois do corte: os dois leem o marco que o corte grava.
  it("o corte deixa o marco, e quem dá grant às portas antigas o lê", () => {
    const corte = semComentario(ler(SQL, "catalogo-corte.sql"));
    expect(corte).toMatch(/insert into interno\.marcos[^;]*'catalogo_so_servidor'/);
    expect(corte).toMatch(/revoke all on function %s from authenticated/);
    for (const a of ["catalogo-com-fronteira.sql", "definer-privilegio-minimo.sql"]) {
      expect(semComentario(ler(SQL, a)), a).toContain("catalogo_so_servidor");
    }
    const limites = semComentario(ler(SQL, "limites-de-uso.sql"));
    expect(limites).toMatch(/create table if not exists interno\.marcos/);
  });

  // As duas do servidor: tiradas do navegador e dadas só à service_role.
  it("as funções do servidor não ficam com o navegador", () => {
    const verificado = semComentario(ler(SQL, "catalogo-verificado.sql"));
    for (const papel of ["public", "anon", "authenticated"]) {
      expect(verificado).toContain(`revoke all on function %s from ${papel}`);
    }
    expect(verificado).toContain("grant execute on function %s to service_role");
    expect(verificado).not.toMatch(/grant[^;]*to (anon|authenticated)/);
  });
});

// ---------- o pré-voo lê a mesma matriz ----------
// O pre-voo-revisao.sql acusa, no banco de produção, sobrecarga e
// definer fora da matriz. Com uma lista própria desatualizada, ele
// passaria a acusar o que está certo — ou a calar o que está errado.
describe("o pré-voo usa a lista da matriz", () => {
  const assinaturas = (texto, bloco) =>
    [...texto.slice(texto.indexOf(bloco)).matchAll(/\('(public\.[^']+)',\s*'(\w+)'\)/g)]
      .map((m) => `${m[1]} ${m[2]}`)
      .sort();

  it("mesmas funções, mesmas classes", () => {
    const daMatriz = assinaturas(
      matriz.slice(0, matriz.indexOf("do $$", matriz.indexOf("insert into matriz_definer"))),
      "insert into matriz_definer"
    );
    const preVoo = semComentario(ler(SQL, "pre-voo-revisao.sql"));
    const doPreVoo = assinaturas(
      preVoo.slice(0, preVoo.indexOf("invoker(assinatura)")),
      "matriz(assinatura, quem)"
    );
    expect(daMatriz.length).toBeGreaterThan(30);
    expect(doPreVoo).toEqual(daMatriz);
  });

  // Sem os textos entre aspas: as orientações do relatório citam
  // comandos ("apagar (drop function)"), e citar não é executar.
  it("não muda nada no banco", () => {
    const preVoo = semComentario(ler(SQL, "pre-voo-revisao.sql")).replace(/'(?:[^']|'')*'/g, "''");
    expect(preVoo).not.toMatch(
      /\b(insert|update|delete|drop|alter|create|grant|revoke|truncate)\b/i
    );
  });
});

describe("o que não pode voltar", () => {
  // O `using (true)` de `buscas` só pode existir no arquivo histórico
  // (busca-cache.sql, fora da instalação). Nenhum arquivo DA ORDEM o
  // recria.
  it("nenhum arquivo da instalação recria a leitura aberta de buscas", () => {
    for (const a of ordem) {
      const texto = semComentario(ler(SQL, a));
      expect(
        /create policy[^;]*on public\.buscas/i.test(texto),
        `${a} cria política em public.buscas — a leitura é só pela busca_em_cache`
      ).toBe(false);
    }
  });

  it("nenhum arquivo dá SELECT direto em buscas", () => {
    for (const a of [...ordem, "storage-sem-listagem.sql"]) {
      const texto = semComentario(ler(SQL, a));
      expect(/grant[^;]*select[^;]*on public\.buscas/i.test(texto), a).toBe(false);
    }
  });

  // É um cache GLOBAL: o dia em que ganhar dono vira histórico de busca
  // por pessoa, que é justamente o que o app não coleta.
  it("buscas não ganhou user_id", () => {
    for (const a of MIGRACOES) {
      const texto = semComentario(ler(SQL, a));
      expect(/alter table public\.buscas[^;]*add column/i.test(texto), a).toBe(false);
    }
    expect(ler(SQL, "esquema-atual.sql")).not.toMatch(
      /create table if not exists public\.buscas \([^)]*user_id/
    );
  });

  it("o Storage não volta a permitir listar o balde inteiro", () => {
    // Quatro no completo (avatars, banners, capas, posts) e três no
    // remendo: o `banners` já nasceu sem listagem, e não tem o que remendar.
    for (const [a, n] of [
      ["storage-completo.sql", 4],
      ["storage-sem-listagem.sql", 3],
    ]) {
      const texto = semComentario(ler(SQL, a));
      const leituras = [
        ...texto.matchAll(/create policy "[^"]+"\s+on storage\.objects for select[^;]*;/gi),
      ];
      expect(leituras.length, a).toBe(n);
      for (const [p] of leituras) expect(p, `${a}: ${p}`).toMatch(/foldername\(name\)\)\[1\]/);
    }
  });

  // Toda migração desta revisão é aditiva: não apaga linha de tabela do
  // app, não trunca, não derruba tabela nem coluna. A faxina que existe é
  // em `interno` (contadores de limite, sal do dia), que é da própria
  // revisão.
  it.each(MIGRACOES)("%s não apaga dado do app", (a) => {
    const texto = semComentario(ler(SQL, a));
    // `truncate` de tabela do app (o `revoke ... truncate on` é o
    // contrário disso, e a temporária da matriz não é dado de ninguém)
    expect(texto).not.toMatch(/\btruncate\s+(table\s+)?(only\s+)?(public|auth|storage)\./i);
    expect(texto).not.toMatch(/delete\s+from\s+public\./i);
    expect(texto).not.toMatch(/drop\s+table/i);
    expect(texto).not.toMatch(/drop\s+column/i);
  });

  // Apagar a conta leva junto o que é da pessoa (ver EXCLUSAO-DE-CONTA.md).
  it("toda coluna de dono nas tabelas internas cascateia ou anula", () => {
    for (const a of MIGRACOES) {
      const texto = semComentario(ler(SQL, a));
      for (const m of texto.matchAll(/references auth\.users\(id\)([^,\n]*)/g)) {
        expect(m[1], `${a}: referência a auth.users sem on delete`).toMatch(
          /on delete (cascade|set null)/
        );
      }
    }
  });
});

// ---------- reexecutar arquivo antigo não reabre o que fechou ----------
// O `bloqueio.sql` está na ordem ANTES da revisão e recria as duas
// funções. Se ele trouxesse as versões antigas, rodá-lo de novo em
// produção reabriria o oráculo de amizade e o e-mail, sem erro nenhum.
describe("o bloqueio.sql já traz as versões endurecidas", () => {
  const bloqueio = semComentario(ler(SQL, "bloqueio.sql"));
  const corpo = (nome) => {
    const i = bloqueio.indexOf(`create or replace function public.${nome}(`);
    expect(i, `${nome} sumiu do bloqueio.sql`).toBeGreaterThan(-1);
    return bloqueio.slice(i, bloqueio.indexOf("$$;", i));
  };

  it("atividade_visivel_para só responde por quem pergunta", () => {
    const f = corpo("atividade_visivel_para");
    expect(f).toContain("quem = auth.uid()");
    expect(f).toContain("not public.ha_bloqueio");
    expect(f).toMatch(/set search_path = ''/);
  });

  it("buscar_por_nick não toca no e-mail", () => {
    const f = corpo("buscar_por_nick");
    expect(f).not.toMatch(/email/i);
    expect(f).not.toMatch(/auth\.users/);
    expect(f).toMatch(/set search_path = ''/);
  });
});

describe("a sonda de RLS mede de verdade", () => {
  // Sem os comentários: eles citam, de propósito, os argumentos errados
  // que a sonda usava.
  const sonda = ler(SQL, "sondar-rls.mjs")
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");

  // Com o argumento errado, o PostgREST responde 404 e a sonda contava
  // como "não existe" — aprovada sem medir.
  it("as RPCs são chamadas com os nomes de argumento reais", () => {
    expect(sonda).toMatch(/"vincular_midia",\s*\{\s*p_ids:/);
    expect(sonda).toMatch(/"registrar_busca",\s*\{\s*p_termo:[^}]*p_midias:/);
    expect(sonda).not.toMatch(/p_chave|p_nome/);
  });

  it("mede o cache, a telemetria e a listagem do Storage", () => {
    expect(sonda).toContain("B lista os termos do cache de busca");
    expect(sonda).toContain("B consulta o cache pela busca_em_cache");
    expect(sonda).toContain("anon lista o balde de capas");
  });

  it("mede as quatro portas de escrita do catálogo, com os argumentos reais", () => {
    expect(sonda).toContain("B grava no catálogo pela função do servidor");
    expect(sonda).toContain("B chama a preparação de consulta do servidor");
    expect(sonda).toContain("B grava no catálogo pela vincular_midia (porta antiga)");
    expect(sonda).toContain("B vota no total pela registrar_total (porta antiga)");
    expect(sonda).toMatch(/"registrar_catalogo_verificado",\s*\{\s*p_usuario:/);
    expect(sonda).toMatch(/"preparar_consulta_catalogo",\s*\{\s*p_usuario:[^}]*p_id:/);
  });
});

// ---------- a cortesia de molduras não vira autoconcessão ----------
// `molduras-cedidas.sql`: o painel cede, a conta só lê as suas. Uma
// política de escrita (ou um grant) acrescentado por distração faria de
// cada conta a sua própria loja de molduras — e nada no app acusaria,
// porque o app nunca escreve ali. As provas de banco estão na seção 9 do
// provas-seguranca.sql; aqui ficam as decisões, sem Postgres.
describe("as molduras cedidas: só o painel escreve", () => {
  const cru = ler(SQL, "molduras-cedidas.sql");
  const sql = semComentario(cru);

  it("entra na instalação depois do perfil-fase-2.sql, que cria a moldura_valida", () => {
    expect(ordem).toContain("molduras-cedidas.sql");
    expect(ordem.indexOf("molduras-cedidas.sql")).toBeGreaterThan(
      ordem.indexOf("perfil-fase-2.sql")
    );
  });

  it("RLS ligada, uma política só, e ela é de leitura da própria linha", () => {
    expect(sql).toMatch(/alter table public\.molduras_cedidas enable row level security/);
    const politicas = [...sql.matchAll(/create policy[\s\S]*?;/g)].map((m) => m[0]);
    expect(politicas).toHaveLength(1);
    expect(politicas[0]).toMatch(/for select to authenticated/);
    expect(politicas[0]).toMatch(/using \(user_id = \(select auth\.uid\(\)\)\)/);
  });

  it("nenhum grant de escrita, e o padrão do Supabase é revogado", () => {
    expect(sql).toMatch(/revoke all on public\.molduras_cedidas from public, anon, authenticated;/);
    expect(sql).toMatch(/grant select on public\.molduras_cedidas to authenticated;/);
    expect(sql).not.toMatch(/grant\s+(insert|update|delete|all|truncate)/i);
    expect(sql).not.toMatch(/for (insert|update|delete|all)\b/i);
    expect(sql).not.toMatch(/to anon/);
  });

  it("não apaga dado nenhum", () => {
    expect(sql).not.toMatch(/\bdrop table\b|\btruncate\b|\bdelete from\b/i);
  });

  it("o app só LÊ a tabela", () => {
    const escreve = fontesDoApp.filter((texto) =>
      /from\(\s*["']molduras_cedidas["']\s*\)[\s\S]{0,80}\.(insert|upsert|update|delete)\(/.test(
        texto
      )
    );
    expect(escreve).toEqual([]);
  });

  it("a sonda e as provas medem a tabela", () => {
    const sonda = ler(SQL, "sondar-rls.mjs");
    expect(sonda).toMatch(/"molduras_cedidas",\s*\n\];/);
    expect(sonda).toContain("B se dá uma moldura (molduras_cedidas)");
    expect(ler(SQL, "instalacao", "provas-seguranca.sql")).toMatch(/9\) MOLDURAS CEDIDAS/);
  });
});

// ---------- a capa do MangaDex não é capa ----------
// Fora do site dele, o `uploads.mangadex.org` responde um cartão "You can
// read this at MangaDex" no lugar da imagem. Em 26/09/2026 eram 32 obras
// do catálogo com ele. A regra de host (`interno.capa_confiavel`) mora em
// DOIS arquivos: o de origem e a migração que a trocou. Se divergirem,
// repetir o de origem traz o MangaDex de volta — foi o que a segunda
// passada das provas pegou, na instalação limpa.
describe("a capa do MangaDex fora do catálogo", () => {
  const definicao = (arquivo) =>
    ler(SQL, arquivo).match(
      /create or replace function interno\.capa_confiavel[\s\S]*?\$function\$;/
    )?.[0];

  it("as duas definições da regra são a mesma", () => {
    const origem = definicao("catalogo-com-fronteira.sql");
    expect(origem).toBeTruthy();
    expect(definicao("catalogo-capa-sem-mangadex.sql")).toBe(origem);
  });

  it("e nenhuma aceita o host do MangaDex", () => {
    for (const arquivo of ["catalogo-com-fronteira.sql", "catalogo-capa-sem-mangadex.sql"]) {
      expect(definicao(arquivo), arquivo).not.toMatch(/mangadex/i);
    }
  });

  it("a migração vem depois do verificado, que ela protege", () => {
    expect(ordem.indexOf("catalogo-capa-sem-mangadex.sql")).toBeGreaterThan(
      ordem.indexOf("catalogo-verificado.sql")
    );
  });

  // Uma URL montada em string (com o `https://` na frente); os
  // comentários citam o host sem o protocolo, e não contam.
  it("a função do servidor não monta URL de capa do MangaDex", () => {
    const fonte = ler(SQL, "functions", "catalogo-verificado", "fonte.ts");
    expect(fonte).not.toMatch(/["'`]https:\/\/uploads\.mangadex\.org/);
  });
});
