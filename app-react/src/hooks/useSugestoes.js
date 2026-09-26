import { useEffect, useRef, useState } from "react";
import { buscarSugestoes, esperaDoAniList } from "../services/capitulosService";
// Os dois números moram no `lib/buscaCache.js` — o comentário de lá
// explica por quê. Eram uma cópia local até a busca do catálogo (a tela
// da descoberta) precisar dos mesmos, e duas cópias divergem no primeiro
// ajuste: a lista do formulário esperaria 600ms e a outra, 400.
import { MINIMO, ATRASO } from "../lib/buscaCache";

// ---------- Sugestões enquanto se digita o nome ----------
// Sai do formulário porque tem quatro armadilhas que só aparecem quando
// alguém digita rápido, e nenhuma delas dá para ver lendo o JSX:
//   - uma busca por tecla afogaria a API (daí o atraso);
//   - a resposta de uma busca antiga pode chegar DEPOIS da nova e
//     sobrescrever o resultado certo (daí o "vivo");
//   - trocar de tela no meio deixa a resposta caindo no vazio;
//   - ESCOLHER uma sugestão escreve o título no campo, e o campo é a
//     entrada deste hook — a lista voltava sozinha (ver `limpar`).
export function useSugestoes(nome, ativo = true, tipo = "manga") {
  const [sugestoes, setSugestoes] = useState([]);
  const [buscando, setBuscando] = useState(false);
  // Segundos de pausa pedidos pelo catálogo. Sem isto, um 429 chega na
  // tela igualzinho a "não achei nada" — e a pessoa tenta de novo, que é
  // o pior momento possível.
  const [espera, setEspera] = useState(0);

  // ---------- "o catálogo respondeu e não tinha nada" ----------
  // Precisa ser estado PRÓPRIO, e não `!buscando && !sugestoes.length`.
  // A lista fica vazia em cinco situações e só UMA delas é "não achei":
  // nome curto demais, nada digitado ainda, busca em andamento, catálogo
  // pedindo pausa, e — a pior — logo depois de a pessoa ESCOLHER uma
  // sugestão, quando o `limpar` esvazia a lista de propósito.
  //
  // Derivar da lista vazia poria "Nenhuma obra encontrada" exatamente no
  // instante em que a obra ACABOU de ser encontrada e escolhida.
  //
  // Por isso ele só é ligado por uma resposta concluída do catálogo, e
  // desligado por todo o resto.
  const [vazio, setVazio] = useState(false);

  // ---------- e "o catálogo não respondeu" também é estado próprio ----------
  // A falha já não virava "nenhuma obra encontrada" (ver o `catch`), mas
  // também não dizia nada: a lista só não aparecia. Desde que a falha do
  // TMDB deixou de cair para o AniList (ver `tmdbBruto`), ela precisa
  // aparecer — senão série e filme ficam mudos justamente quando a busca
  // parou de mentir.
  const [falhou, setFalhou] = useState(false);

  // A escolha que a pessoa ACABOU de fazer na lista: título E tipo. Não é
  // estado porque não desenha nada — é só memória de "esta pergunta já foi
  // respondida"; ver `limpar`, no fim do arquivo.
  //
  // O TIPO faz parte da pergunta. Guardando só o título, trocar o chip de
  // mídia depois de escolher (escolheu o mangá, quis o anime) caía neste
  // mesmo guarda e a lista nunca vinha do catálogo novo — o defeito que
  // este hook já teve uma vez, quando `tipo` não estava nas dependências.
  const jaEscolhido = useRef(null);

  useEffect(() => {
    if (!ativo || (nome || "").trim().length < MINIMO) {
      setSugestoes([]);
      setBuscando(false);
      setVazio(false);
      setFalhou(false);
      return;
    }
    // O nome E o tipo são exatamente o que a pessoa escolheu: não há o
    // que sugerir. Trocar qualquer um dos dois volta a valer como
    // pergunta nova.
    const escolha = jaEscolhido.current;
    if (escolha && escolha.nome === nome && escolha.tipo === tipo) {
      setSugestoes([]);
      setBuscando(false);
      setVazio(false);
      setFalhou(false);
      return;
    }
    let vivo = true;
    setBuscando(true);
    setVazio(false);
    setFalhou(false);
    const t = setTimeout(() => {
      buscarSugestoes(nome, tipo)
        .then((r) => {
          if (!vivo) return;
          const achados = r || [];
          setSugestoes(achados);
          setVazio(achados.length === 0);
        })
        // A falha NÃO liga o `vazio`: "o catálogo não respondeu" é outra
        // coisa de "o catálogo não tem". Dizer "nenhuma obra encontrada"
        // quando a rede caiu manda a pessoa preencher à mão sem motivo.
        .catch(() => {
          if (!vivo) return;
          setSugestoes([]);
          setFalhou(true);
        })
        .finally(() => {
          if (!vivo) return;
          setBuscando(false);
          setEspera(esperaDoAniList());
        });
    }, ATRASO);

    return () => {
      vivo = false;
      clearTimeout(t);
    };
    // tipo entra nas dependências porque trocar de "mangá" para "anime"
    // com o nome já digitado muda o catálogo consultado — a lista antiga
    // ficaria na tela apontando para a fonte errada
  }, [nome, ativo, tipo]);

  // ---------- por que `limpar` recebe um título ----------
  // Escolher uma sugestão escreve o título dela no campo Nome — e o campo
  // é a entrada deste hook. Esvaziar a lista não bastava: 600ms depois o
  // efeito rodava de novo com o nome novo, ia à rede e a MESMA lista
  // reaparecia por cima do formulário já preenchido.
  //
  // Na tela isso parecia que o toque não tinha funcionado, e o segundo
  // toque só reescolhia a mesma obra — dava certo por acidente. No
  // celular era pior ainda: a lista voltava depois de a pessoa já ter
  // rolado para os outros campos.
  //
  // Passando o título escolhido, o efeito reconhece a pergunta que ele
  // mesmo acabou de responder e fica quieto. Qualquer edição posterior
  // no campo muda o nome, e aí volta a sugerir — corrigir o título não
  // pode deixar a pessoa sem lista.
  //
  // Sem argumento (limpar()) continua sendo só "esvazie a lista".
  const limpar = (tituloEscolhido = null) => {
    jaEscolhido.current = tituloEscolhido === null ? null : { nome: tituloEscolhido, tipo };
    setSugestoes([]);
    // ---------- e NÃO mexe no `vazio` ----------
    // A primeira versão zerava aqui também, por simetria. É inalcançável:
    // `limpar` sempre vem de escolher uma sugestão, e para haver sugestão
    // para escolher a busca precisa ter achado algo — ou seja, `vazio` já
    // é falso. E o efeito que roda logo depois cai no guarda do
    // `jaEscolhido`, que zera de novo.
    //
    // Ficou de fora porque a mutação provou: apagar aquela linha não
    // derrubava teste nenhum. Linha que nenhum teste consegue matar é
    // linha que faz a suíte parecer mais forte do que é.
  };

  return { sugestoes, buscando, espera, vazio, falhou, limpar };
}
