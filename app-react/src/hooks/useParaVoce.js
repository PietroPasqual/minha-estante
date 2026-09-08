import { useEffect, useMemo, useState } from "react";
import { esperaDoAniList, popularesPorGenero } from "../services/capitulosService";
import { generoDoAniList } from "../lib/generos";
import { diversificar, generosParaVoce, TIPO_PADRAO, tiposParaVoce } from "../lib/gostos";
import { indiceDaEstante } from "../lib/vinculoCatalogo";

// A cada "recarregar", o pedido cresce deste tanto — o mesmo desenho do
// "ver mais" da busca no catálogo (useBuscaCatalogo.js), e pelo mesmo
// motivo: sem crescer, pedir de novo bate no MESMO cache de 24h (ver
// `comCache`) e devolve a mesma lista, já toda dispensada.
const POR_VEZ = 12;
const TETO = 36;

// ---------- "Para você", montado de peças que já existiam ----------
// O caminho inteiro, em seis passos, e nenhum deles adivinha nada:
//
//   1. `generosParaVoce` lê a estante e devolve até dois gêneros COM a
//      frase que explica cada um (lib/gostos.js).
//   2. `tiposParaVoce` lê a MESMA estante e devolve TODOS os tipos
//      recomendáveis presentes — mangá, anime e livro, os três se a
//      estante tiver os três — em vez de travar no mais frequente e
//      nunca mostrar o resto.
//   3. `generoDoAniList` traduz cada gênero para o nome que a fonte
//      conhece — o que ela não conhece não vira consulta — e cada par
//      (gênero, tipo) é UMA pergunta ao catálogo.
//   4. `popularesPorGenero` pergunta ao AniList, com o mesmo porteiro de
//      429 e o mesmo cache de 24h da busca.
//   5. O que já está na sua estante e o que você dispensou saem fora; o
//      filtro de tipo (escolhido NA TELA, sem nova consulta) entra bem
//      aqui, antes de cortar franquia — filtrar depois do corte deixaria
//      um tipo minoritário com menos cards do que ele realmente tem.
//   6. `diversificar` intercala o que sobrou e corta franquia repetida.
//
// A justificativa viaja com o item desde o passo 1, e o TIPO viaja desde
// o passo 3: cada card carrega o motivo e o tipo que o trouxe. É isso
// que impede a frase (e a unidade — capítulo, episódio, página) de
// descrever uma coisa enquanto o card mostra outra.
export function useParaVoce({ obras, escolhidos, dispensadas, filtroTipo, tipoPreferido }) {
  // `escolhidos` chega do armazenamento como array NOVO a cada leitura, e
  // a referência trocada refaria as duas consultas ao catálogo sem nada
  // ter mudado. A chave de texto é o que a memória compara.
  const chaveEscolhidos = (escolhidos || []).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const generos = useMemo(() => generosParaVoce(obras, escolhidos), [obras, chaveEscolhidos]);
  // Quem marcou um gênero à mão em geral não tem estante — e sem estante
  // não há tipo para ler NELA. A escolha viraria um convite que não liga
  // nada, então cai no tipo padrão. Já a estante só de série e filme NÃO
  // cai: lá o silêncio é a resposta certa (ver `tiposParaVoce`). Em
  // qualquer um dos dois casos o critério é a ESTANTE inteira — todas as
  // obras que a pessoa tem, e não um recorte de favoritadas.
  const escolheuAMao = generos.length > 0 && generos[0].base === "escolhido";
  const tipos = useMemo(() => {
    if (tipoPreferido) return [tipoPreferido];
    const daEstante = tiposParaVoce(obras);
    if (daEstante.length) return daEstante;
    return escolheuAMao ? [TIPO_PADRAO] : [];
  }, [obras, tipoPreferido, escolheuAMao]);
  // O filtro é validado AQUI, contra os tipos que a própria estante tem
  // agora — e não por quem chama. Um tipo que a pessoa filtrou e que
  // sumiu da estante (a última obra dele foi apagada) não pode deixar a
  // seção presa numa aba vazia para sempre; ele simplesmente deixa de
  // filtrar, sem exigir que a tela se lembre de limpar a escolha.
  const filtroValido = filtroTipo && tipos.includes(filtroTipo) ? filtroTipo : null;

  const [resposta, setResposta] = useState(null);
  // O pedido de "quanto buscar", com a pergunta que ele responde: troca
  // de gênero ou tipo (nova pergunta) volta ao tamanho padrão; apertar
  // "recarregar" NA MESMA pergunta pede mais — o `tentativa` garante que
  // essa segunda tentativa refaça a consulta mesmo quando o tamanho já
  // bateu no teto (ver comentário no `recarregar`, abaixo).
  const chaveDaPergunta = `${generos.map((g) => g.genero).join(",")}|${tipos.join(",")}`;
  const [pedido, setPedido] = useState({ chave: chaveDaPergunta, quantos: POR_VEZ, tentativa: 0 });
  const quantos = pedido.chave === chaveDaPergunta ? pedido.quantos : POR_VEZ;
  const tentativa = pedido.chave === chaveDaPergunta ? pedido.tentativa : 0;
  // A pergunta inteira numa string: gêneros, tipos, quantos e tentativa.
  // Trocar qualquer um faz a consulta de novo; nada mais faz.
  const pergunta = `${chaveDaPergunta}|${quantos}|${tentativa}`;
  const podeRecomendar = generos.length > 0 && tipos.length > 0;

  useEffect(() => {
    if (!podeRecomendar) return undefined;
    let vivo = true;

    // Uma pergunta por combinação de gênero e tipo — todas em paralelo:
    // são consultas independentes, e em série a espera seria a soma.
    // `generoDoAniList` traduz cada gênero uma vez só; o mesmo nome
    // serve para todos os tipos.
    const combinacoes = generos.flatMap((g) => tipos.map((tipo) => ({ g, tipo })));
    Promise.all(
      combinacoes.map(async ({ g, tipo }) => {
        const nome = generoDoAniList(g.genero);
        if (!nome) return [];
        const lista = await popularesPorGenero(nome, tipo, quantos);
        // O motivo e o TIPO entram AQUI, colados no item: é o que
        // garante que a frase e a unidade do card sejam a regra que o
        // trouxe, mesmo com tipos misturados na mesma lista.
        return lista.map((sug) => ({ sug, motivo: g.motivo, genero: g.genero, tipo }));
      })
    ).then(
      (listas) => vivo && setResposta({ pergunta, listas, erro: false, espera: esperaDoAniList() }),
      () => vivo && setResposta({ pergunta, listas: [], erro: true, espera: esperaDoAniList() })
    );

    return () => {
      vivo = false;
    };
  }, [pergunta, podeRecomendar, generos, tipos, quantos]);

  const atual = resposta && resposta.pergunta === pergunta ? resposta : null;

  // ---------- o que sai da lista, e por quê ----------
  // O que já está na sua estante (a mesma conferência das outras listas,
  // por vínculo ou por nome e tipo — e o tipo aqui é o do PRÓPRIO item,
  // não um único tipo da seção), o que você dispensou, e — se a pessoa
  // filtrou por tipo NA TELA — o que não é esse tipo. Os três saem ANTES
  // de diversificar: cortar franquia ou filtrar por tipo depois poderia
  // gastar a vaga de um item que ia ser removido logo em seguida, e um
  // tipo minoritário sobraria com menos cards do que tinha direito.
  const itens = useMemo(() => {
    if (!atual || atual.erro) return [];
    const indice = indiceDaEstante(obras);
    const fora = new Set(dispensadas || []);
    const limpas = atual.listas
      .filter((lista) => !filtroValido || lista.every((it) => it.tipo === filtroValido))
      .map((lista) =>
        lista.filter(
          ({ sug, tipo }) =>
            !fora.has(String(sug.id)) && !indice.obraDe({ titulo: sug.titulo, tipo })
        )
      );
    // O título mora dentro do embrulho (`{ sug, motivo, tipo }`), e sem
    // dizer isso o corte de franquia não corta nada — ver `diversificar`.
    return diversificar(limpas, undefined, (item) => item.sug.titulo);
  }, [atual, obras, dispensadas, filtroValido]);

  return {
    itens,
    tipos,
    generos,
    podeRecomendar,
    carregando: podeRecomendar && !atual,
    erro: Boolean(atual && atual.erro),
    // Sem candidato depois de tirar o que você tem, o que dispensou e o
    // filtro de tipo: é diferente de falhar, e a tela diz outra coisa.
    vazio: Boolean(atual && !atual.erro && itens.length === 0),
    // O 429 chega aqui como lista vazia (ver `porGeneroNaRede`), e a tela
    // precisa saber diferenciar "acabaram os candidatos" de "o catálogo
    // pediu uma pausa" — a mesma distinção que a busca já faz.
    espera: (atual && atual.espera) || 0,
    // Ainda dá para pedir mais: some quando o pedido já bateu no teto E
    // a pergunta é a mesma — depois de trocar de gênero ele volta a
    // valer, porque a pergunta nova começa do tamanho padrão de novo.
    podeRecarregar: quantos < TETO,
    // ---------- por que "recarregar" pede MAIS, e não só de novo ----------
    // Pedir de NOVO com o mesmo tamanho bate no mesmo cache de 24h (ver
    // `comCache`, chave por gênero+tipo+quantos) e devolve a MESMA lista
    // — que, se a pessoa dispensou tudo o que via, é uma lista vazia de
    // novo. Crescer o pedido é uma chave de cache DIFERENTE, e vai à
    // rede buscar candidatos que a tela ainda não tinha mostrado.
    //
    // O `tentativa` sempre soma, mesmo com o pedido já no teto: sem ele,
    // apertar de novo numa FALHA de rede (não numa lista dispensada)
    // ficaria sem efeito nenhum, porque nem gênero, nem tipo, nem
    // `quantos` teriam mudado para refazer a pergunta.
    recarregar: () =>
      setPedido((p) => {
        const base =
          p.chave === chaveDaPergunta
            ? p
            : { chave: chaveDaPergunta, quantos: POR_VEZ, tentativa: 0 };
        return {
          chave: chaveDaPergunta,
          quantos: Math.min(TETO, base.quantos + POR_VEZ),
          tentativa: base.tentativa + 1,
        };
      }),
  };
}
