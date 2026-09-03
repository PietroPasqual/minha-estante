// ---------- O pedaço que some quando o deploy sai por baixo ----------
// Quase tudo neste app é adiado: doze modais no `App.jsx` e três seções
// na `HomePage.jsx`. Cada um é um `import()` que só acontece quando a
// pessoa abre aquela tela — e o nome do arquivo pedido foi decidido no
// build que gerou o `index.html` que está rodando NAQUELA aba.
//
// Numa aba aberta desde antes de um deploy, esse nome já não existe. A
// hospedagem devolve o `index.html` para qualquer caminho que não exista
// (a regra `/* /index.html 200`), o `import()` recebe HTML no lugar de
// JavaScript e rejeita. O `ErrorBoundary` segura a tela, mas o modal não
// abre e nada explica o que houve. Recarregar resolve, e ninguém tem
// como adivinhar isso.
//
// O salva-vidas do `index.html` NÃO cobre este caso: ele escuta o
// `error` do `<script type="module">` principal, que é o caminho de
// quem chega com a página velha. Aqui a página montou, funcionou, e só
// falhou ao pedir um pedaço — bem depois de aquele ouvinte ter deixado
// de importar.
//
// ---------- por que duas tentativas, e não uma ----------
// A primeira falha não distingue "o arquivo sumiu" de "a rede piscou", e
// as duas curas são opostas: rede pede paciência, arquivo sumido pede
// recarga. Tentar de novo é barato e resolve a rede sem incomodar
// ninguém. Se falhar de novo, a hipótese que sobra é a que só a recarga
// conserta.

const ESPERA = 400;

// Uma recarga por sessão, pelo mesmo motivo do `primeiraVezQue()` do
// index.html: se a causa NÃO for o pedaço velho, recarregar não resolve
// e a segunda tentativa falha igual — e aí seriam recargas em laço, na
// cara de quem já está sem conseguir abrir a tela.
const MARCA = "estanty-recarga-pedaco";

// LER o sessionStorage já estoura quando o armazenamento está bloqueado
// (aba anônima de alguns navegadores, cookies barrados). Sem o try, a
// exceção subiria no lugar do erro de verdade. Falhou ao ler? Trata como
// "já tentei" — não recarrega, e deixa o erro original aparecer.
function primeiraRecargaDaSessao(sessao) {
  try {
    if (sessao.getItem(MARCA)) return false;
    sessao.setItem(MARCA, "1");
    return true;
  } catch {
    return false;
  }
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Envolve o `import()` de um pedaço adiado.
 *
 * As dependências entram por parâmetro porque este código só roda quando
 * o deploy saiu por baixo da aba — sem injetá-las, o caminho da recarga
 * não teria como ser exercitado, e ele é justamente o que precisa estar
 * certo no dia ruim.
 *
 * @param {() => Promise<any>} carregar o `() => import("...")` de sempre
 */
export function adiar(carregar, opcoes = {}) {
  const {
    espera = ESPERA,
    recarregar = () => globalThis.location.reload(),
    sessao = globalThis.sessionStorage,
  } = opcoes;

  return carregar().catch(async () => {
    await esperar(espera);
    try {
      return await carregar();
    } catch (erro) {
      if (!primeiraRecargaDaSessao(sessao)) throw erro;
      recarregar();
      // Promessa que nunca assenta, de propósito: a página está indo
      // embora. Rejeitar aqui piscaria a tela de erro do `ErrorBoundary`
      // no instante antes da recarga, o que é ruído puro — a pessoa veria
      // um erro e uma recarga por um defeito que já está sendo curado.
      return new Promise(() => {});
    }
  });
}
