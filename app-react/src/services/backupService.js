// @ts-check
import { sb } from "../lib/supabase";
import * as estanteService from "./estanteService";
import { baixarArquivo } from "../lib/navegador";
import { escrever, ler } from "../lib/armazenamento";
import {
  CAMPOS_DA_OBRA,
  VERSAO,
  limparObra,
  paraCsv,
  problemaNoArquivo,
  problemaNoTamanho,
  relatorio,
  repartir,
} from "../lib/backup";
import { FONTES, montarCompleto, nomeDoArquivo } from "../lib/exportacao";

// Ordenação única para que a paginação não repita ou pule linhas empatadas.
/** @type {Record<string, string[]>} */
const ORDEM_EXPORTACAO = {
  perfis: ["user_id"],
  perfis_share: ["user_id"],
  metas: ["user_id"],
  obras_notas: ["obra_id"],
  colecoes: ["user_id", "nome"],
  seguidores: ["seguidor", "seguido"],
  grupo_membros: ["grupo_id", "user_id"],
  curtidas: ["obra_id", "user_id"],
  curtidas_atividade: ["atividade_id", "user_id"],
  visitas: ["dono"],
};

// ---------- Camada de serviço: Backup ----------
// Exporta as obras num JSON e importa de volta sem duplicar.

// A lista de ACEITE mora em lib/backup.js, e é a mesma dos dois lados:
// o que se exporta é o que se aceita importar. Antes era lista de
// RECUSA — tirava seis campos internos e deixava passar todo o resto,
// inclusive campo inventado, que o `insert` recusa e leva a obra junto.

/** @param {Record<string, any>[]} obras */
export function exportarObras(obras) {
  if (!obras.length) throw new Error("Nada para exportar ainda.");
  const backup = {
    // O nome mudou de "Minha Estante" para "Estanty", e trocar aqui é
    // seguro porque a LEITURA nunca conferiu este campo: o `importarObras`
    // abaixo procura `dados.obras` e ignora o resto. Arquivo exportado
    // com o nome antigo continua entrando sem nenhum tratamento especial.
    app: "Estanty",
    versao: VERSAO,
    exportado_em: new Date().toISOString(),
    total: obras.length,
    obras: obras.map(limparObra),
  };
  const nome = `estanty-${new Date().toISOString().slice(0, 10)}.json`;
  const ok = baixarArquivo(JSON.stringify(backup, null, 2), nome);
  if (!ok) throw new Error("O navegador bloqueou o download. Tente por outro navegador.");

  escrever("achv:backup", "1"); // conquista "Precavido"
  return obras.length;
}

// ---------- quando foi o último backup, neste aparelho ----------
// Por conta, porque o aparelho pode ser dividido. Só o aparelho sabe: o
// banco não registra downloads, e um plano sem cópia automática do banco
// (supabase/README-backup.md) depende de a pessoa lembrar de fazer.
/** @param {string} userId */
const chaveDoBackup = (userId) => `backup:ultimo:${userId}`;
/** @param {string} userId */
export const anotarBackup = (userId) => escrever(chaveDoBackup(userId), String(Date.now()));
/** @param {string} userId @returns {number|null} */
export const ultimoBackup = (userId) => Number(ler(chaveDoBackup(userId))) || null;

/** @param {Record<string, any>[]} obras */
export function exportarObrasCsv(obras) {
  if (!obras.length) throw new Error("Nada para exportar ainda.");
  const nome = `estanty-${new Date().toISOString().slice(0, 10)}.csv`;
  if (!baixarArquivo(paraCsv(obras.map(limparObra)), nome, "text/csv;charset=utf-8")) {
    throw new Error("O navegador bloqueou o download. Tente por outro navegador.");
  }
  return obras.length;
}

/**
 * Lê o arquivo e diz o que ele traria, SEM gravar nada — a prévia que o
 * BackupCard mostra antes de confirmar. Mesmas recusas da importação
 * (tamanho, JSON quebrado, versão futura), e o mesmo `repartir`.
 *
 * @param {File} file
 * @param {{name?: string}[]} obrasAtuais
 * @returns {Promise<{ total: number, novas: number, duplicadas: number, invalidas: number }>}
 */
export async function previaDoBackup(file, obrasAtuais) {
  const grande = problemaNoTamanho(file.size ?? 0);
  if (grande) throw new Error(grande);
  let dados;
  try {
    dados = JSON.parse(await file.text());
  } catch {
    throw new Error("Arquivo não é um JSON válido.");
  }
  const problema = problemaNoArquivo(dados, file.size ?? 0);
  if (problema) throw new Error(problema);
  const lista = Array.isArray(dados) ? dados : dados.obras;
  const { validas, duplicadas, invalidas } = repartir(lista, obrasAtuais);
  return {
    total: lista.length,
    novas: validas.length,
    duplicadas,
    invalidas: invalidas.length,
  };
}

// Em blocos: uma de cada vez deixava a importação de um backup grande
// lentíssima (100 obras = 100 esperas), e todas de uma vez sobrecarrega
// o banco. Dez por vez é um meio-termo confortável.
const BLOCO = 10;

/**
 * Lê o arquivo e insere o que ainda não existe.
 *
 * ---------- por que o retorno tem quatro montes ----------
 * Devolvia SÓ a lista das criadas, e tudo o que não entrava virava a
 * mesma ausência: duplicata, arquivo quebrado e recusa do banco ficavam
 * indistinguíveis. A tela lia essa ausência de um jeito só — "Todas as
 * obras do arquivo já estão na estante" —, então trezentas obras
 * falhando eram anunciadas como sucesso.
 *
 * @param {File} file
 * @param {{name?: string}[]} obrasAtuais
 * @param {string} userId
 * @param {(p: {feitas: number, total: number}) => void} [aoAndar]
 * @param {() => boolean} [estaAtiva] guarda da sessão que iniciou a importação
 * @returns {Promise<{criadas: object[], duplicadas: number,
 *   invalidas: {linha:number,nome:string,motivo:string}[],
 *   falhas: {linha:number,nome:string,motivo:string}[]}>}
 */
export async function importarObras(file, obrasAtuais, userId, aoAndar, estaAtiva = () => true) {
  const conferirSessao = () => {
    if (!estaAtiva()) throw new Error("A sessão mudou. Inicie a importação novamente.");
  };
  conferirSessao();
  // O tamanho é conferido ANTES de ler: um arquivo de centenas de MB
  // trava a aba no `file.text()`, antes de qualquer mensagem aparecer.
  const grande = problemaNoTamanho(file.size ?? 0);
  if (grande) throw new Error(grande);

  let dados;
  try {
    dados = JSON.parse(await file.text());
  } catch {
    throw new Error("Arquivo não é um JSON válido.");
  }
  conferirSessao();

  const problema = problemaNoArquivo(dados, file.size ?? 0);
  if (problema) throw new Error(problema);

  const lista = Array.isArray(dados) ? dados : dados.obras;
  const { validas, duplicadas, invalidas } = repartir(lista, obrasAtuais);

  const criadas = [];
  const falhas = [];

  for (let i = 0; i < validas.length; i += BLOCO) {
    conferirSessao();
    const parte = validas.slice(i, i + BLOCO);
    const feitas = await Promise.all(
      parte.map(async ({ linha, obra }) => {
        try {
          return { nova: await estanteService.criarObra({ ...obra, user_id: userId }) };
        } catch (e) {
          // Uma obra recusada não pode levar as outras junto — mas o
          // motivo dela não pode sumir. É ele que vai para o relatório.
          return { falha: { linha, nome: obra.name, motivo: motivoLegivel(e) } };
        }
      })
    );
    conferirSessao();
    for (const r of feitas) {
      if (r.nova) criadas.push(r.nova);
      else falhas.push(r.falha);
    }
    // Contado sobre o que foi TENTADO, e não sobre o que deu certo: uma
    // barra que só anda quando acerta trava na cara de quem tem obra com
    // problema, e parece que o app morreu. Mesma regra do importService.
    if (aoAndar) aoAndar({ feitas: Math.min(i + BLOCO, validas.length), total: validas.length });
  }

  return { criadas, duplicadas, invalidas, falhas };
}

// O que o servidor disse, em português e sem entranhas. O código vai
// junto quando existe: é ele que identifica o caso no suporte.
/**
 * Recebe o que um `catch` pegou, que sob `strict` é `unknown` — e é a
 * verdade: o que foi lançado pode ser qualquer coisa. A leitura do
 * código passa pela conversão, e o resto do corpo já é defensivo.
 * @param {unknown} e
 */
function motivoLegivel(e) {
  const erro = /** @type {{ code?: unknown, message?: unknown }} */ (e || {});
  const codigo = String(erro.code || "");
  if (codigo === "23505") return "já existe uma obra igual";
  if (codigo === "42501") return "o servidor recusou a gravação";
  if (codigo === "23514" || codigo === "22P02")
    return "algum valor está fora do que o banco aceita";
  if (codigo === "PGRST204" || codigo === "42703")
    return "o arquivo tem um campo que o banco não conhece";
  const msg = String(erro.message || "");
  if (/fetch|network|timeout/i.test(msg)) return "a conexão caiu no meio";
  return codigo ? `recusada pelo servidor (${codigo})` : "recusada pelo servidor";
}

/**
 * O relatório do que não entrou, como arquivo.
 * @param {Parameters<typeof relatorio>[0]} resultado
 */
export function baixarRelatorio(resultado) {
  const nome = `estanty-importacao-${new Date().toISOString().slice(0, 10)}.txt`;
  return baixarArquivo(relatorio(resultado), nome, "text/plain");
}

export { CAMPOS_DA_OBRA };

// ---------- Exportar TODOS os meus dados ----------
// Outra coisa que a exportação da estante: é tudo o que existe desta
// conta no banco — perfil, mensagens, amizades, denúncias, referências
// ao que foi enviado. Serve para levar embora, para conferir o que o app
// guarda, e para antes de apagar a conta.
//
// Roda com a sessão da própria pessoa: quem decide o que ela pode ler é
// a RLS, e não este arquivo. Se uma política mudar amanhã, a exportação
// devolve menos — e o campo `incompleto` conta isso, em vez de entregar
// um arquivo furado com cara de completo.
/**
 * @param {string} userId
 * @param {(p: {feitas: number, total: number, o_que: string}) => void} [aoAndar]
 */
/**
 * @param {string} userId
 * @param {(p: { feitas: number, total: number, o_que: string }) => void} [aoAndar]
 */
export async function reunirTodosOsDados(userId, aoAndar) {
  /** @type {Record<string, any[]>} */
  const dados = {};
  /** @type {{ o_que: string, motivo: string }[]} */
  const erros = [];

  for (let i = 0; i < FONTES.length; i++) {
    const fonte = FONTES[i];
    if (aoAndar) aoAndar({ feitas: i, total: FONTES.length, o_que: fonte.chave });
    try {
      const linhas = [];
      for (;;) {
        let consulta = sb.from(fonte.tabela).select("*");
        if (fonte.por) consulta = consulta.eq(fonte.por, userId);
        if (fonte.ou) {
          consulta = consulta.or(fonte.ou.map((c) => `${c}.eq.${userId}`).join(","));
        }
        for (const coluna of ORDEM_EXPORTACAO[fonte.tabela] || ["id"]) {
          consulta = consulta.order(coluna, { ascending: true });
        }
        const { data, error } = await consulta.range(linhas.length, linhas.length + 499);
        if (error) throw error;
        // O teto do servidor pode ser menor que o solicitado.
        if (!data?.length) break;
        linhas.push(...data);
      }
      dados[fonte.chave] = linhas;
    } catch (e) {
      // Uma tabela que falha não pode levar as outras dezenove junto —
      // mas também não pode sumir sem deixar rastro.
      dados[fonte.chave] = [];
      erros.push({ o_que: fonte.chave, motivo: motivoLegivel(e) });
    }
  }

  if (aoAndar) aoAndar({ feitas: FONTES.length, total: FONTES.length, o_que: "" });
  return montarCompleto({ dados, erros });
}

/**
 * Reúne e baixa. Devolve o arquivo montado para quem chamou poder dizer
 * o que saiu — e o que não saiu.
 */
/**
 * @param {string} userId
 * @param {(p: { feitas: number, total: number, o_que: string }) => void} [aoAndar]
 */
export async function exportarTodosOsDados(userId, aoAndar) {
  const arquivo = await reunirTodosOsDados(userId, aoAndar);
  const ok = baixarArquivo(JSON.stringify(arquivo, null, 2), nomeDoArquivo());
  if (!ok) throw new Error("O navegador bloqueou o download. Tente por outro navegador.");
  return arquivo;
}
