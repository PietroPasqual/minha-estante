import { useEffect, useState } from "react";
import { buscarSugestoes, esperaDoAniList } from "../services/capitulosService";
import { MINIMO, ATRASO } from "../lib/buscaCache";

// ---------- Procurar uma obra que você ainda NÃO tem ----------
// A irmã do `useSugestoes`, e as duas chamam o mesmo serviço: o
// `buscarSugestoes`, com o cache do aparelho, o cache compartilhado, os
// dois catálogos por tipo e o porteiro do 429 que já existem. Nada de
// rede é reimplementado aqui.
//
// ---------- por que não é o MESMO hook ----------
// A tentação foi grande, e a resposta está nos estados. O do formulário
// tem uma regra que só faz sentido lá: ESCOLHER uma sugestão escreve o
// título no campo, o campo é a entrada do hook, e a lista voltava sozinha
// por cima do formulário já preenchido (o `jaEscolhido` existe para
// isso). E ele não tem estado de erro de propósito — falha vira lista
// vazia, porque ali a lista é um enfeite ao lado de um campo de texto.
//
// Aqui a lista é A TELA. "Não achei nada" e "não deu para perguntar" são
// respostas diferentes, e só a segunda tem "Tentar novamente"; "o
// catálogo pediu uma pausa" é uma terceira, e mandar tentar de novo nela
// é o pior conselho possível.
//
// O que os dois PRECISAM compartilhar são os dois números — quanto texto
// vira consulta e quanto tempo parado antes de ir à rede —, e esses
// moram no `lib/buscaCache.js`. Duas cópias deles divergiriam no primeiro
// ajuste, com uma tela esperando 600ms e a outra 400.

// ---------- quantos resultados por vez ----------
// Doze, e não os cinco do formulário: lá a lista é um menu ao lado de um
// campo; aqui é a tela inteira, e cinco resultados num monitor deixam
// mais espaço vazio que conteúdo.
export const POR_VEZ = 12;

// ---------- e por que "ver mais" PEDE MAIS, em vez de pedir a página 2 ----------
// Não existe página 2 para pedir. O `buscarSugestoes` de mangá e de livro
// consulta DUAS fontes em paralelo e funde os resultados por id (ver
// `mesclarSugestoes`): a segunda página de cada fonte, fundida, não é a
// segunda página da lista — obras que a fusão juntou numa só apareceriam
// de novo, e a ordem de relevância se perderia entre as duas metades.
//
// Pedir mais itens da MESMA consulta é o que as fontes suportam de
// verdade (`limit` no MangaDex, `perPage` no AniList, `limit` na Open
// Library), e é honesto: a lista cresce por baixo, sem repetir nem pular
// nada. O custo é refazer a consulta — e o cache do aparelho guarda cada
// tamanho separadamente, então voltar para 12 é de graça.
const TETO = 36;

export function useBuscaCatalogo(termo, tipo) {
  // Uma resposta só, com a pergunta que a gerou dentro. Guardar
  // `resultados` e `buscando` em estados separados abriria a janela em
  // que a lista já é da busca nova e o "carregando" ainda é da velha.
  const [resposta, setResposta] = useState(null);
  const [tentativa, setTentativa] = useState(0);

  const limpo = String(termo || "").trim();
  const curto = limpo.length < MINIMO;
  const consulta = `${limpo}|${tipo}`;

  // ---------- quantos itens, PRESO à consulta ----------
  // Trocar o termo ou o tipo recomeça do primeiro punhado: manter 36
  // resultados pedidos para a busca anterior faria a consulta nova
  // demorar mais sem ninguém ter pedido.
  //
  // Derivado, e não zerado num efeito: um `setQuantos` no corpo de um
  // efeito é renderização em cascata (é o que o
  // `react-hooks/set-state-in-effect` cobra), e aqui não é preciso —
  // basta o pedido guardar a que consulta ele pertence.
  const [pedido, setPedido] = useState({ consulta: "", quantos: POR_VEZ });
  const quantos = pedido.consulta === consulta ? pedido.quantos : POR_VEZ;
  const pergunta = `${consulta}|${quantos}|${tentativa}`;

  useEffect(() => {
    if (curto) return undefined;
    let vivo = true;
    const t = setTimeout(() => {
      buscarSugestoes(limpo, tipo, quantos).then(
        // A espera é lida JUNTO da resposta, e não depois: é o 429 que
        // acabou de acontecer que interessa, não o de dez minutos atrás.
        (r) =>
          vivo && setResposta({ pergunta, itens: r || [], erro: false, espera: esperaDoAniList() }),
        // A falha NÃO vira lista vazia: dizer "nenhuma obra encontrada"
        // quando a rede caiu manda a pessoa cadastrar à mão sem motivo.
        () => vivo && setResposta({ pergunta, itens: [], erro: true, espera: esperaDoAniList() })
      );
    }, ATRASO);

    return () => {
      vivo = false;
      clearTimeout(t);
    };
    // `pergunta` carrega termo, tipo, tamanho e tentativa: qualquer um
    // deles muda a consulta, e a resposta velha é descartada pela
    // comparação lá embaixo mesmo que chegue depois.
  }, [pergunta, limpo, tipo, quantos, curto]);

  const atual = resposta && resposta.pergunta === pergunta ? resposta : null;

  return {
    resultados: atual ? atual.itens : [],
    // "Ainda estou perguntando" é tudo que não é uma resposta para ESTA
    // pergunta — inclusive o intervalo em que a pessoa acabou de digitar
    // e o pedido ainda nem saiu.
    buscando: !curto && !atual,
    // Só depois de uma resposta concluída, e nunca a partir da lista
    // vazia: ela também está vazia enquanto se digita.
    vazio: Boolean(atual && !atual.erro && atual.itens.length === 0),
    erro: Boolean(atual && atual.erro),
    // Segundos de pausa pedidos pelo catálogo. Sem isto, um 429 chega na
    // tela igualzinho a "não achei nada" — e a pessoa tenta de novo, que
    // é o pior momento possível.
    espera: (atual && atual.espera) || 0,
    curto,
    // Há mais para pedir? Só quando a resposta veio CHEIA: uma lista
    // menor que o pedido é o catálogo dizendo que acabou.
    temMais: Boolean(atual && !atual.erro && atual.itens.length >= quantos && quantos < TETO),
    verMais: () => setPedido({ consulta, quantos: Math.min(TETO, quantos + POR_VEZ) }),
    // Quantos foram pedidos, para a tela poder dizer o ALCANCE do que
    // está mostrando em vez de deixar parecer que é o catálogo inteiro.
    quantos,
    tentarDeNovo: () => setTentativa((n) => n + 1),
  };
}
