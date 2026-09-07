import { useEffect, useMemo, useState } from "react";
import { esperaDoAniList, popularesPorGenero } from "../services/capitulosService";
import { generoDoAniList } from "../lib/generos";
import { diversificar, generosParaVoce, TIPO_PADRAO, tipoParaVoce } from "../lib/gostos";
import { indiceDaEstante } from "../lib/vinculoCatalogo";

// ---------- "Para você", montado de peças que já existiam ----------
// O caminho inteiro, em cinco passos, e nenhum deles adivinha nada:
//
//   1. `generosParaVoce` lê a estante e devolve até dois gêneros COM a
//      frase que explica cada um (lib/gostos.js).
//   2. `generoDoAniList` traduz cada um para o nome que a fonte conhece
//      — o que ela não conhece não vira consulta.
//   3. `popularesPorGenero` pergunta ao AniList, com o mesmo porteiro de
//      429 e o mesmo cache de 24h da busca.
//   4. O que já está na sua estante e o que você dispensou saem fora.
//   5. `diversificar` intercala os dois gêneros e corta franquia
//      repetida, para a seção não virar uma prateleira só.
//
// A justificativa viaja com o item desde o passo 1: cada card carrega o
// motivo do gênero que o trouxe. É isso que impede a frase de descrever
// uma regra e a lista de obedecer a outra.
export function useParaVoce({ obras, escolhidos, dispensadas, tipoPreferido }) {
  // `escolhidos` chega do armazenamento como array NOVO a cada leitura, e
  // a referência trocada refaria as duas consultas ao catálogo sem nada
  // ter mudado. A chave de texto é o que a memória compara.
  const chaveEscolhidos = (escolhidos || []).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const generos = useMemo(() => generosParaVoce(obras, escolhidos), [obras, chaveEscolhidos]);
  // Quem marcou um gênero à mão em geral não tem estante — e sem estante
  // não há tipo preferido para ler. A escolha viraria um convite que não
  // liga nada, então cai no tipo padrão. Já a estante só de série e filme
  // NÃO cai: lá o silêncio é a resposta certa (ver `tipoParaVoce`).
  const escolheuAMao = generos.length > 0 && generos[0].base === "escolhido";
  const tipo = tipoPreferido || tipoParaVoce(obras) || (escolheuAMao ? TIPO_PADRAO : null);

  const [resposta, setResposta] = useState(null);
  // O contador do "Tentar novamente": ele entra na pergunta, então
  // apertar o botão é literalmente fazer outra pergunta — sem um segundo
  // efeito e sem um caminho de recarga paralelo ao normal.
  const [tentativa, setTentativa] = useState(0);
  // A pergunta inteira numa string: gêneros, tipo e tentativa. Trocar
  // qualquer um faz a consulta de novo; nada mais faz.
  const pergunta = `${generos.map((g) => g.genero).join(",")}|${tipo}|${tentativa}`;
  const podeRecomendar = generos.length > 0 && Boolean(tipo);

  useEffect(() => {
    if (!podeRecomendar) return undefined;
    let vivo = true;

    // As duas em paralelo: são consultas independentes, e em série a
    // espera seria a soma.
    Promise.all(
      generos.map(async (g) => {
        const nome = generoDoAniList(g.genero);
        if (!nome) return [];
        const lista = await popularesPorGenero(nome, tipo);
        // O motivo entra AQUI, colado no item: é o que garante que a
        // frase do card seja a regra que o trouxe.
        return lista.map((sug) => ({ sug, motivo: g.motivo, genero: g.genero }));
      })
    ).then(
      (listas) => vivo && setResposta({ pergunta, listas, erro: false, espera: esperaDoAniList() }),
      () => vivo && setResposta({ pergunta, listas: [], erro: true, espera: esperaDoAniList() })
    );

    return () => {
      vivo = false;
    };
  }, [pergunta, podeRecomendar, generos, tipo]);

  const atual = resposta && resposta.pergunta === pergunta ? resposta : null;

  // ---------- o que sai da lista, e por quê ----------
  // O que você já tem (a mesma conferência das outras listas, por vínculo
  // ou por nome e tipo) e o que você dispensou. Os dois saem ANTES de
  // diversificar: cortar franquia primeiro poderia gastar a vaga de uma
  // franquia com um item que ia ser removido logo depois.
  const itens = useMemo(() => {
    if (!atual || atual.erro) return [];
    const indice = indiceDaEstante(obras);
    const fora = new Set(dispensadas || []);
    const limpas = atual.listas.map((lista) =>
      lista.filter(
        ({ sug }) => !fora.has(String(sug.id)) && !indice.obraDe({ titulo: sug.titulo, tipo })
      )
    );
    // O título mora dentro do embrulho (`{ sug, motivo }`), e sem dizer
    // isso o corte de franquia não corta nada — ver `diversificar`.
    return diversificar(limpas, undefined, (item) => item.sug.titulo);
  }, [atual, obras, dispensadas, tipo]);

  return {
    itens,
    tipo,
    generos,
    podeRecomendar,
    carregando: podeRecomendar && !atual,
    erro: Boolean(atual && atual.erro),
    // Sem candidato depois de tirar o que você tem e o que dispensou: é
    // diferente de falhar, e a tela diz outra coisa.
    vazio: Boolean(atual && !atual.erro && itens.length === 0),
    // O 429 chega aqui como lista vazia (ver `porGeneroNaRede`), e a tela
    // precisa saber diferenciar "acabaram os candidatos" de "o catálogo
    // pediu uma pausa" — a mesma distinção que a busca já faz.
    espera: (atual && atual.espera) || 0,
    recarregar: () => setTentativa((n) => n + 1),
  };
}
