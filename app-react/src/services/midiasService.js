// @ts-check
import { sb } from "../lib/supabase";
import { paraMidia } from "../lib/catalogo";
import { estaOffline } from "../lib/fila";

// ---------- Camada de serviço: catálogo canônico ----------
// Uma função só: pegar a obra que a pessoa escolheu na lista de
// sugestões e descobrir (ou criar) a linha correspondente em `midias`,
// devolvendo o uuid para guardar em `obras.midia_id`.
//
// ---------- a regra que manda neste arquivo ----------
// NADA aqui pode impedir alguém de salvar uma obra. Vínculo com o
// catálogo é enfeite: melhora trilha, ranking e descoberta, e a estante
// funciona inteira sem ele. Toda falha — offline, catálogo fora do ar,
// Edge Function ainda não publicada, cota de consulta estourada — vira
// `null`, e a obra salva com `midia_id` nulo, exatamente como as que já
// existem.
//
// Por isso não há `throw` em lugar nenhum e o erro não vai para a
// tabela de erros: enquanto a `catalogo-verificado` não for publicada,
// TODA escolha de sugestão falharia aqui, e isso encheria o registro de
// erro com uma coisa só, que já se sabe qual é.
//
// ---------- quem grava no catálogo é o servidor ----------
// O navegador manda só a identidade escolhida (`ids` e `tipo`). A Edge
// Function consulta a fonte e grava o que ELA respondeu — título, capa,
// total —, e é a única com permissão para isso (supabase/
// catalogo-verificado.sql). Uma conta não escreve mais o nome ou o total
// de uma obra que todo mundo lê.

const ESPERA = 8000;

// Sem isto, uma requisição pendurada deixa a promessa viva para sempre
// e o formulário fica esperando um vínculo que não vem.
/**
 * @template T
 * @param {PromiseLike<T>} promessa
 * @param {number} ms
 * @returns {Promise<T | { demorou: true }>}
 */
const comLimite = (promessa, ms) =>
  Promise.race([
    promessa,
    new Promise((resolve) => setTimeout(() => resolve({ demorou: true }), ms)),
  ]);

/**
 * @param {Record<string, any>} sugestao
 * @param {string} [tipo]
 */
export async function vincular(sugestao, tipo = "manga") {
  const params = paraMidia(sugestao, tipo);
  // Sugestão sem id externo ou sem título não pode ser vinculada.
  if (!params) return null;

  // Offline nem tenta: seria esperar 8 segundos para falhar do mesmo
  // jeito. A obra vai para a fila e salva sem vínculo.
  if (estaOffline()) return null;

  try {
    // Enviar só a identidade escolhida. Título, sinopse e demais dados
    // serão consultados no provedor pela Edge Function.
    const r = /** @type {{ demorou?: true, data?: any, error?: { message?: string } }} */ (
      await comLimite(
        sb.functions.invoke("catalogo-verificado", {
          body: { ids: params.p_ids, tipo: params.p_tipo },
        }),
        ESPERA
      )
    );

    if (r && r.demorou) {
      console.warn("[estante] catálogo demorou demais; obra salva sem vínculo.");
      return null;
    }
    if (!r || r.error) {
      console.warn("[estante] não deu para vincular ao catálogo:", r && r.error && r.error.message);
      return null;
    }
    return typeof r.data?.midia_id === "string" ? r.data.midia_id : null;
  } catch (e) {
    console.warn("[estante] catálogo indisponível; obra salva sem vínculo.");
    return null;
  }
}

// ---------- Ler UMA linha do catálogo ----------
// A ficha da descoberta abre com o que a lista já tem (título, capa,
// tipo) e completa aqui: sinopse, gêneros, ano, títulos alternativos e a
// situação da publicação. É CONSULTA, e só: nenhuma linha nasce por este
// caminho — quem escreve em `midias` é a função de catálogo verificado,
// chamada quando alguém ESCOLHE uma sugestão no formulário. Abrir uma
// ficha não pode cadastrar nada no catálogo compartilhado.
//
// ---------- por que esta função ERRA, ao contrário do `vincular` ----------
// A regra do topo do arquivo — "toda falha vira `null`" — existe porque
// vínculo é enfeite: a obra salva sem ele e ninguém percebe. Aqui a
// falha tem consequência visível: a ficha ficaria para sempre com um
// "carregando…" ou, pior, mostrando "sem sinopse" para uma obra que TEM
// sinopse. São coisas diferentes, e a tela precisa saber qual é qual
// para oferecer "Tentar novamente" só numa delas.
//
// Offline não é caso à parte de propósito: a promessa do `fetch` falha
// rápido sem rede, e a tela responde a mesma coisa nos dois casos.

// ---------- o que a ficha lê da linha ----------
// Escrito por extenso em vez de `*`: a `midias` tem `ids_externos`,
// `fonte`, `vezes_buscada` e `buscada_em`, que são de manutenção do
// catálogo e não têm o que fazer numa tela. Pedir só o que se desenha é
// também o que faz o teste de colunas (services/colunas-do-banco.test.js)
// conferir esta consulta contra o `@typedef MidiaLinha`.
const CAMPOS_DA_FICHA =
  "id, tipo, titulo, titulo_alt, sinopse, capa_url, generos, ano, adulto, total, pub";

// ---------- o cache é de sessão, e de propósito ----------
// Reabrir a mesma ficha (ou passar por ela nas duas listas, que repetem
// obras) não pode custar uma consulta a cada toque. Fica na memória, e
// não no `localStorage`, por duas razões: a linha do catálogo muda quando
// alguém melhora o cadastro — guardá-la por dias serviria dado velho sem
// ninguém para invalidá-lo — e o aparelho já guarda estante, histórico e
// buscas ali, com espaço que não é infinito.
//
// Metadado compartilhado, então trocar de conta não o invalida: não há
// nada de ninguém aqui. (A nota da comunidade, essa, NÃO é cacheada — ver
// o comentário no `notasService`: é média que muda com o que os outros
// fazem.)
const guardadas = new Map();
// As promessas em voo. Sem isto, a ficha aberta duas vezes antes da
// primeira resposta dispara duas consultas iguais.
const emVoo = new Map();

/**
 * @param {string} id
 * @returns {Promise<object|null>} a linha, ou `null` se ela não existe
 * @throws quando a consulta falha — quem chama distingue os dois casos
 */
export async function buscarMidia(id) {
  if (!id) return null;
  if (guardadas.has(id)) return guardadas.get(id);
  if (emVoo.has(id)) return emVoo.get(id);

  const promessa = (async () => {
    // `maybeSingle` e não `single`: id que não está na tabela é resposta
    // legítima (`null`), e não erro. Com `single` o PostgREST devolve
    // PGRST116 e a ficha mostraria "falhou" para uma obra que apenas não
    // tem linha no catálogo.
    const { data, error } = await sb
      .from("midias")
      .select(CAMPOS_DA_FICHA)
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    // Só resposta boa entra no cache: guardar a falha faria o "Tentar
    // novamente" devolver a mesma falha sem tocar na rede.
    guardadas.set(id, data || null);
    return data || null;
  })();

  emVoo.set(id, promessa);
  try {
    return await promessa;
  } finally {
    emVoo.delete(id);
  }
}

// ---------- os ids externos das obras que a pessoa TEM ----------
// A recomendação boa parte de uma obra que você gostou ("quem gostou de
// Berserk também gostou de..."), e para perguntar isso ao AniList é
// preciso o id DELE — que mora no `ids_externos` da linha do catálogo.
//
// Numa consulta só, e não uma por obra: são até dez sementes, e dez
// idas ao banco para montar uma lista seriam dez esperas em série na
// abertura da aba.
//
// Devolve um Map de `midia_id` para o id do AniList. Obra sem vínculo
// não entra aqui — e isso é esperado, não é falha: a maior parte da
// estante de hoje não tem vínculo, e a recomendação por gênero continua
// existindo para elas.
/**
 * @param {(string|null|undefined)[]|null|undefined} midiaIds
 * @returns {Promise<Map<string, string>>}
 */
export async function idsDoAniList(midiaIds) {
  const ids = [...new Set((midiaIds || []).filter(Boolean))];
  if (!ids.length) return new Map();

  const { data, error } = await sb.from("midias").select("id, ids_externos").in("id", ids);
  // Falha aqui não derruba a recomendação: ela cai para o caminho por
  // gênero, que não depende de vínculo nenhum.
  if (error || !data) return new Map();

  const mapa = new Map();
  for (const linha of data) {
    const externo = linha && linha.ids_externos;
    const anilist = externo && externo.anilist;
    // O jsonb guarda TEXTO (ver `lib/catalogo.js`), e o AniList pede
    // Int — a conversão é aqui, uma vez, e não em cada chamador.
    const numero = Number(anilist);
    if (Number.isFinite(numero) && numero > 0) mapa.set(linha.id, numero);
  }
  return mapa;
}

// Só os testes chamam: o cache é de sessão, e uma sessão de verdade não
// tem por que esquecê-lo.
export const esquecerMidias = () => {
  guardadas.clear();
  emVoo.clear();
};
