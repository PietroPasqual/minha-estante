import {
  BALDES,
  Passo,
  Resultado,
  padraoDaCapa,
  pastaNoBalde,
  podeApagarOAuth,
} from "./plano.ts";

// ============================================================
//  A orquestração da exclusão — sem Deno e sem rede
//
//  O `index.ts` ao lado monta o cliente do Supabase e chama isto. Aqui
//  não há `Deno`, nem `createClient`, nem `fetch`: as operações chegam
//  como funções, e por isso a ORDEM e o TRATAMENTO DE FALHA — que é o
//  que dá para errar — rodam na suíte do projeto.
//
//  O plano inteiro está em `supabase/EXCLUSAO-DE-CONTA.md`, seções 2 e 5.
// ============================================================

/** O que a casca precisa saber fazer. */
export interface Operacoes {
  /** `update obras set cover_url = null where cover_url like <padrão>` */
  anularCapas(padrao: string): Promise<void>;
  /** Os caminhos dentro de um balde, sob a pasta da pessoa. */
  listarArquivos(balde: string, pasta: string): Promise<string[]>;
  apagarArquivos(balde: string, caminhos: string[]): Promise<void>;
  /** `denunciante_id` e `alvo_dono_id` viram nulos. */
  anonimizarDenuncias(uid: string): Promise<void>;
  apagarUsuario(uid: string): Promise<void>;
}

/**
 * Executa a exclusão inteira, continuando depois de uma falha.
 *
 * Seção 5: a função NÃO para no primeiro erro. Ela devolve
 * `{ apagado, faltou }`, e a tela mostra o que faltou em vez de dizer
 * "conta apagada". Todo passo é idempotente por construção — apagar o
 * que já não existe não é erro —, então a pessoa entra de novo e repete,
 * e a segunda tentativa encontra menos coisa.
 */
export async function executarExclusao(ops: Operacoes, uid: string): Promise<Resultado> {
  const apagado: Passo[] = [];
  const faltou: Passo[] = [];

  const tentar = async (passo: Passo, oQueFazer: () => Promise<void>) => {
    try {
      await oQueFazer();
      apagado.push(passo);
    } catch {
      // O erro não sobe. Deixar a exceção passar abortaria os passos
      // seguintes — e o passo seguinte pode ser o único que ainda dá
      // certo. Qual foi o erro não interessa a quem chamou: interessa o
      // que ficou por fazer, e isso está em `faltou`.
      faltou.push(passo);
    }
  };

  // ---------- 1. as capas que amigos copiaram ----------
  // ANTES de apagar os arquivos, e não depois. Se viesse depois e a
  // função morresse no meio, sobraria obra apontando para arquivo que já
  // não existe — quebrado E sem conserto automático. Nesta ordem, uma
  // falha no meio deixa capa nula com o arquivo ainda no lugar, que é o
  // estado inofensivo.
  await tentar("capas_anuladas", () => ops.anularCapas(padraoDaCapa(uid)));

  // ---------- 2. os arquivos ----------
  // Não é essencial (ver `ESSENCIAIS` no plano.ts): arquivo órfão é o
  // único resto tolerável, e a faxina do `limpar-storage.sql` o pega.
  //
  // Um balde que falha não leva o outro junto — por isso o `tentar` está
  // dentro do laço, e não em volta dele.
  for (const balde of BALDES) {
    await tentar("storage", async () => {
      const caminhos = await ops.listarArquivos(balde, pastaNoBalde(uid));
      // Listagem vazia não é erro: quem nunca trocou o avatar não tem
      // pasta, e pedir para apagar nada faria a operação estourar à toa.
      if (caminhos.length) await ops.apagarArquivos(balde, caminhos);
    });
  }

  // ---------- 3. as denúncias ----------
  // DECIDIDO em 03/09/2026 (seção 4.2): a denúncia FICA e o id vira
  // nulo. O registro de moderação sobrevive, a ligação com a pessoa não.
  //
  // Isto depende de um `alter table` que ainda não foi rodado
  // (`denuncias.denunciante_id` é `not null` hoje). Sem ele o passo
  // falha, entra em `faltou`, e o Auth NÃO é apagado — que é exatamente
  // o comportamento certo: melhor a conta sobreviver do que sobreviver
  // pela metade.
  await tentar("denuncias_anonimizadas", () => ops.anonimizarDenuncias(uid));

  // ---------- 4. o Auth, por último ----------
  // Enquanto o usuário existe, tudo é retomável. Apagando-o antes,
  // qualquer falha depois deixa arquivos e linhas órfãos sem ninguém que
  // possa alcançá-los.
  if (podeApagarOAuth(apagado)) {
    await tentar("auth", () => ops.apagarUsuario(uid));
  } else {
    faltou.push("auth");
  }

  // `storage` pode aparecer duas vezes (um por balde). Quem lê a lista
  // quer saber O QUE faltou, não quantas vezes.
  return { apagado: [...new Set(apagado)], faltou: [...new Set(faltou)] };
}
