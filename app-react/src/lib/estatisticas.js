// ---------- Estatísticas da estante ----------
// Uma função pura por métrica. Nada de React, nada de Supabase, nada de
// consulta: recebe a lista de obras e devolve número.
//
// ---------- o que este arquivo NÃO faz ----------
// Não filtra arquivadas. Quem chama passa a lista já ativa (o hook
// `useObrasAtivas` existe justamente para isso, e a regra mora em
// lib/arquivo.js). Filtrar de novo aqui criaria uma segunda definição de
// "obra que conta" — e quando as duas divergissem, ninguém saberia qual
// está certa.
//
// ---------- a escala das notas ----------
// `obras.rating` vai de 0 a 10, e cada unidade é MEIA estrela: 10 é o
// cinco estrelas cheio (ver components/Estrelas.jsx). Zero não é "nota
// zero", é "não avaliei" — o app nunca grava zero como avaliação, e é
// por isso que todo cálculo aqui começa descartando o que não é > 0.

import { nomeDeGenero } from "./generos";

// Abaixo disso, desvio padrão é ruído com aparência de precisão: com
// três notas, uma obra que você odiou muda o número inteiro. A tela
// mostra a média e diz que ainda faltam notas, em vez de desenhar uma
// dispersão que não significa nada.
export const MINIMO_NOTAS = 5;

// As notas que valem, na ordem em que apareceram. Sai daqui, e não de um
// `.filter()` em cada função, para "o que conta como nota" ter uma
// definição só.
export function notasDe(obras) {
  const notas = [];
  for (const o of obras || []) {
    const n = Number(o && o.rating);
    if (isFinite(n) && n > 0) notas.push(Math.min(10, n));
  }
  return notas;
}

// ---------- Histograma ----------
// Dez faixas, de 1 a 10. É o gráfico que mais diz sobre uma pessoa: quem
// só dá 8, 9 e 10 aparece na hora.
//
// A nota é arredondada para o inteiro mais próximo porque a importação
// do AniList traz decimal (9.5 numa escala de 0-10), e o app só oferece
// meia estrela — sem arredondar, essas obras cairiam fora de todas as
// faixas e sumiriam do gráfico sem deixar rastro.
//
// `maximo` volta junto porque quem desenha a barra precisa da escala, e
// calcular isso no componente seria a regra vazando para a tela.
export function histogramaDeNotas(obras) {
  const notas = notasDe(obras);
  const barras = Array.from({ length: 10 }, (_, i) => ({ nota: i + 1, n: 0 }));

  for (const n of notas) {
    const faixa = Math.min(10, Math.max(1, Math.round(n)));
    barras[faixa - 1].n++;
  }

  return {
    barras,
    total: notas.length,
    maximo: barras.reduce((m, b) => Math.max(m, b.n), 0),
  };
}

// ---------- Média e desvio ----------
// Desvio POPULACIONAL (divide por n, não por n-1). A diferença importa e
// a escolha é deliberada: aqui não se estima a dispersão de um universo
// maior a partir de uma amostra — estas SÃO todas as notas que a pessoa
// deu. Descrever o conjunto inteiro é exatamente o caso do divisor n.
export function mediaEDesvio(obras) {
  const notas = notasDe(obras);
  const n = notas.length;
  if (!n) return { n: 0, media: null, desvio: null, suficiente: false };

  const media = notas.reduce((a, b) => a + b, 0) / n;
  const variancia = notas.reduce((s, x) => s + (x - media) * (x - media), 0) / n;

  return {
    n,
    media: arredondar(media),
    desvio: arredondar(Math.sqrt(variancia)),
    // A porta única do "dado insuficiente". Quem desenha pergunta isto e
    // não recalcula o limite — dois lugares decidindo o mesmo iam
    // divergir no dia em que o número mudasse.
    suficiente: n >= MINIMO_NOTAS,
  };
}

const arredondar = (x) => Math.round(x * 10) / 10;

// ---------- A frase ----------
// Um número sozinho não diz nada para quem não pensa em desvio padrão.
// "1.9" não significa nada; "suas notas variam bastante" significa.
//
// Devolve null quando não há nota suficiente, em vez de uma frase
// hedged do tipo "talvez você goste de tudo": afirmar pouco com pouca
// certeza é pior do que não afirmar. A tela mostra o convite a avaliar
// mais obras.
export function fraseDeNotas({ n, media, desvio, suficiente }) {
  if (!suficiente || media === null) return null;

  // A dispersão vem primeiro porque é a que mais surpreende quem lê: a
  // média é intuitiva, o espalhamento não.
  const espalhamento = desvio < 1 ? "concentradas" : desvio > 2.2 ? "espalhadas" : "variadas";

  if (espalhamento === "concentradas") {
    if (media >= 8.5) {
      return `Você dá nota alta para quase tudo — média ${media}, e quase todas as ${n} notas perto dela.`;
    }
    return `Suas ${n} notas ficam quase todas perto de ${media}: você pontua com régua estável.`;
  }

  if (espalhamento === "espalhadas") {
    return `Média ${media}, mas suas notas vão de um extremo ao outro — você separa bem o que ama do que só terminou.`;
  }

  if (media >= 8.5) return `Média ${media}: você é generoso, com algumas exceções.`;
  if (media <= 6) return `Média ${media}: você é exigente com nota.`;
  return `Média ${media}, com variação saudável entre as ${n} notas.`;
}

// ---------- Contra a média dos amigos ----------
// Separada da frase acima porque depende de um dado que pode não existir:
// amigo nenhum, ou amigos que não avaliam. Nesse caso devolve null e a
// tela simplesmente não mostra a linha — em vez de "0.0 acima da média",
// que soaria como um fato.
//
// A diferença só é dita quando passa de meia estrela (0.5 na escala de
// 10). Abaixo disso é empate, e chamar de "acima" um 0.1 seria dar
// significado a ruído.
export function contraAmigos(media, mediaAmigos) {
  if (media === null || mediaAmigos === null || mediaAmigos === undefined) return null;
  const deles = Number(mediaAmigos);
  if (!isFinite(deles) || deles <= 0) return null;

  const diff = arredondar(media - deles);
  if (Math.abs(diff) < 0.5)
    return { diff, texto: `Na média dos seus amigos (${arredondar(deles)}).` };

  return {
    diff,
    texto:
      diff > 0
        ? `${diff} acima da média dos seus amigos (${arredondar(deles)}).`
        : `${Math.abs(diff)} abaixo da média dos seus amigos (${arredondar(deles)}).`,
  };
}

// ---------- Quantas faltam ----------
// Para a tela poder dizer "faltam 2 notas" em vez de "dados
// insuficientes", que não diz o que fazer.
export const faltamParaDesvio = (n) => Math.max(0, MINIMO_NOTAS - (Number(n) || 0));

// ---------- Gêneros ----------
// ---------- de onde vem o gênero, e por quê ----------
// Havia duas procedências possíveis, e elas divergem:
//
//   `midias.generos[]` — gênero de verdade, vindo do catálogo. Só que o
//   cliente NUNCA lê essa coluna de volta (nenhum service busca), e ela
//   só existe para obra vinculada pelo `vincular()`, que roda unicamente
//   quando alguém ESCOLHE uma sugestão no formulário. Obra digitada à
//   mão, restaurada de backup ou importada do AniList/MyAnimeList não
//   tem `midia_id` nenhum.
//
//   `obras.tags` — está sempre em memória, cobre 100% da estante, mas
//   mistura gênero com rótulo pessoal ("reler depois", "_arquivada").
//
// A escolha é cruzar os dois: conta a TAG, mas só quando ela é um gênero
// conhecido. A lista dos dois catálogos é fechada e mora no
// lib/generos.js, que já é a porta única do assunto — então "reler
// depois" não vira gênero, e obra sem vínculo nenhum continua contando.
//
// O preço: gênero que o catálogo conhece mas não está naquele mapa fica
// de fora. É o preço certo — errar para menos numa contagem é melhor do
// que inventar categorias com as anotações particulares de cada um.

// Abaixo disso, "melhor avaliado" é sorte. Um gênero com uma obra nota
// 10 lideraria o ranking para sempre, e a lista diria mais sobre o acaso
// do que sobre gosto.
export const MINIMO_POR_GENERO = 3;

// Os gêneros de UMA obra, já no nome que o app escreve, sem repetir.
// Repetição acontece de verdade: quem tem "ação" e "Ação" nas tags (uma
// digitada, outra aceita da sugestão) contaria a mesma obra duas vezes.
export function generosDaObra(obra) {
  const vistos = new Set();
  const saida = [];
  for (const t of (obra && obra.tags) || []) {
    const nome = nomeDeGenero(t);
    if (!nome || vistos.has(nome)) continue;
    vistos.add(nome);
    saida.push(nome);
  }
  return saida;
}

// ---------- A tabela por gênero ----------
// Devolve contagem E nota média juntas, porque são a mesma varredura e
// porque a comparação entre as duas é justamente o que interessa: o
// gênero que você mais consome raramente é o que você mais gosta.
//
// `comNota` é separado de `n` de propósito. Um gênero com 12 obras e 2
// avaliadas tem média de 2 notas, não de 12 — quem ordenar por média
// precisa saber disso, e um número só esconderia.
export function porGenero(obras) {
  const mapa = new Map();

  for (const o of obras || []) {
    const nota = Number(o && o.rating);
    const temNota = isFinite(nota) && nota > 0;

    for (const g of generosDaObra(o)) {
      if (!mapa.has(g)) mapa.set(g, { genero: g, n: 0, comNota: 0, soma: 0 });
      const linha = mapa.get(g);
      linha.n++;
      if (temNota) {
        linha.comNota++;
        linha.soma += Math.min(10, nota);
      }
    }
  }

  return [...mapa.values()].map(({ genero, n, comNota, soma }) => ({
    genero,
    n,
    comNota,
    media: comNota ? Math.round((soma / comNota) * 10) / 10 : null,
  }));
}

// ---------- Os dois rankings ----------
// Separados porque respondem a perguntas diferentes. O desempate é pelo
// nome, e não é detalhe: sem ele a ordem de dois gêneros empatados muda
// a cada carregamento — a lista "pisca" e ninguém entende por quê.
export function generosMaisLidos(obras, limite = 5) {
  return porGenero(obras)
    .sort((a, b) => b.n - a.n || a.genero.localeCompare(b.genero, "pt-BR"))
    .slice(0, limite);
}

// Só entra quem tem nota suficiente para a média significar alguma
// coisa. Devolver os outros "ordenados por média nula" seria pior do que
// não devolvê-los.
export function generosMelhorAvaliados(obras, limite = 5, minimo = MINIMO_POR_GENERO) {
  return porGenero(obras)
    .filter((g) => g.comNota >= minimo)
    .sort((a, b) => b.media - a.media || a.genero.localeCompare(b.genero, "pt-BR"))
    .slice(0, limite);
}

// ---------- Quantas obras a contagem não enxerga ----------
// A tela precisa poder dizer "18 obras sem gênero" em vez de mostrar um
// gráfico que parece cobrir a estante inteira. É a mesma disciplina do
// `faltamParaDesvio`: nomear o buraco em vez de deixá-lo invisível.
export const semGenero = (obras) =>
  (obras || []).filter((o) => generosDaObra(o).length === 0).length;
