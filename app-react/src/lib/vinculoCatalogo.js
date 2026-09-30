import { normalizar, TIPOS } from "./helpers";

// ---------- A mesma obra, dos dois lados da ponte ----------
// O catálogo fala de MÍDIA (a linha compartilhada) e a estante fala de
// OBRA (a sua cópia). Toda tela de descoberta precisa responder à mesma
// pergunta antes de desenhar qualquer botão: "esta mídia já está na
// minha estante, e em qual obra?".
//
// A regra vivia escrita duas vezes — uma na tira das populares, outra
// dentro do `adicionarDoCatalogo` —, e as duas já eram diferentes por
// dentro: a tela guardava dois `Set` e a loja fazia dois `some()`. Duas
// cópias de uma comparação são duas chances de responder diferente sobre
// a mesma obra, e a tela dizendo "Na estante" enquanto a loja cria uma
// segunda cópia é o tipo de defeito que ninguém reporta como bug — parece
// que "o app duplicou sozinho".
//
// ---------- por que o NOME não basta sozinho ----------
// A conferência por nome existe porque a maior parte da estante nasceu
// antes do catálogo e não tem `midia_id`: sem ela, quem já tem a obra à
// moda antiga ganharia uma cópia. Mas nome puro funde o que não é a
// mesma coisa — o mangá e o anime de "Vinland Saga" são duas obras, com
// dois progressos, em duas unidades (cap. e ep.). Fundidos, o botão diria
// "já está na sua estante" para quem quer começar a adaptação, e não há
// tela nenhuma onde desfazer isso.
//
// Por isso o nome só vale ACOMPANHADO DO TIPO. Adaptação, temporada e
// edição continuam sendo casos que o nome não distingue (nem aqui, nem no
// resto do app), e quem tem duas edições do mesmo mangá continua com uma
// obra só — mas o corte por tipo é o que dá para afirmar com o dado que
// existe hoje.
//
// ---------- e por que não pelos ids das fontes ----------
// AniList, MangaDex e TMDB têm cada um o seu id, e o `lib/catalogo.js` já
// os normaliza. Só que eles moram em `midias`, e não em `obras`: a
// estante guarda o `midia_id` e nada mais. Comparar por fonte exigiria
// trazer a linha do catálogo de cada obra da pessoa — e o `midia_id` já é
// o representante dessas fontes, porque é a chave que o catálogo
// (`midiasService.vincular`) devolve a partir delas.

// A mesma régua do `tipoDe` do helpers: tipo ausente ou desconhecido é
// "manga". Sem isto, a obra antiga gravada sem tipo nunca casaria com a
// mídia — e a conferência por nome, que existe justamente para a estante
// velha, deixaria de valer para ela.
const tipoDe = (v) => (TIPOS[v] ? v : "manga");

// `null` quando não há nome: obra sem nome não casa com nada, e uma chave
// vazia casaria com todas as outras sem nome.
//
// O `:` como junta é seguro porque o `normalizar` só deixa passar letras,
// números e espaço — nenhum nome normalizado o contém, então "anime:x"
// nunca colide com outro par tipo/nome.
const chaveDeNome = (nome, tipo) => {
  const limpo = normalizar(nome);
  return limpo ? `${tipoDe(tipo)}:${limpo}` : null;
};

// ---------- o índice, para quem pergunta vinte vezes seguidas ----------
// A tira desenha dez cartões e a lista da semana outros dez, e cada um
// precisa da resposta. Varrer a estante (centenas de obras) por cartão são
// vinte varreduras a cada desenho; montado uma vez por mudança na estante,
// é uma.
export function indiceDaEstante(obras) {
  const porId = new Map();
  const porNome = new Map();
  for (const o of obras || []) {
    if (!o) continue;
    // A PRIMEIRA vence, nos dois mapas: a estante chega ordenada, e quem
    // tem a obra repetida deve cair sempre na mesma cópia — senão "Abrir
    // na minha estante" abriria uma obra hoje e outra amanhã.
    if (o.midia_id && !porId.has(o.midia_id)) porId.set(o.midia_id, o);
    const chave = chaveDeNome(o.name, o.tipo);
    if (chave && !porNome.has(chave)) porNome.set(chave, o);
  }

  return {
    // A obra da estante que corresponde à mídia, ou `null`.
    obraDe(midia) {
      if (!midia) return null;
      // O vínculo ganha do nome quando existe: ele pega inclusive a obra
      // guardada com outro título (o principal do MangaDex vem no idioma
      // original — ver `lib/catalogo.js`).
      const vinculada = midia.midia_id ? porId.get(midia.midia_id) : null;
      if (vinculada) return vinculada;
      // `titulo` é como o catálogo chama; `name`, como a estante chama.
      // Aceitar os dois deixa esta função servir aos dois lados sem que
      // quem chama precise traduzir antes.
      const chave = chaveDeNome(midia.titulo || midia.name, midia.tipo);
      return (chave && porNome.get(chave)) || null;
    },
  };
}

// ---------- a identidade de uma mídia, em uma chave ----------
// A mesma régua do índice, para quem precisa de um NOME para a coisa: a
// trava contra o toque dobrado da loja, por exemplo, que antes usava o
// `midia_id` cru e ficava sem chave nenhuma quando a mídia vinha de uma
// busca (resultado de catálogo externo ainda não tem linha em `midias`).
//
// `null` só quando não há nem id nem título — o mesmo caso em que não há
// obra para adicionar.
export function chaveDaMidia(midia) {
  if (!midia) return null;
  return midia.midia_id || chaveDeNome(midia.titulo || midia.name, midia.tipo);
}

// A mesma pergunta, para uma mídia só. Quem tem uma lista inteira para
// conferir monta o índice; quem tem uma, chama isto.
export const obraDaMidia = (obras, midia) => indiceDaEstante(obras).obraDe(midia);
