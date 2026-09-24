// ---------- A foto de uma pessoa, num lugar só ----------
// Ela era desenhada em ONZE arquivos, cada um com a própria cópia de
// `url ? <img/> : primeira letra`. Onze cópias da mesma decisão são onze
// lugares para a moldura da Fase 2 chegar — e dez para ela esquecer de
// chegar.
//
// ---------- por que `classe`, e não `tamanho` ----------
// O plano pedia uma prop `tamanho`. Não dá, sem mudar a tela: o tamanho
// (e a borda, e o raio) vem de classes que são de SUPERFÍCIE, não de
// escala — `rail-avatar` tem 28px e borda fina, `perfil-avatar` tem
// 96px com sombra dura, `feed-avatar` tem 34px e é redondo, e
// `perfil-avatar-sm` é o de 32px dos cartões de amigo. Não existe uma
// escala "pequeno/médio/grande" por trás delas.
//
// Inventar uma aqui significaria reescrever o CSS das onze superfícies,
// que é justamente o que esta etapa não pode fazer — ela troca a árvore
// por uma igual, e tem teste de estrutura provando que é igual. Quando o
// CSS for unificado, `tamanho` entra por cima de `classe` sem quebrar
// ninguém.
//
// ---------- `aria-hidden` é o padrão, e não um descuido ----------
// Em toda superfície o avatar aparece ao LADO do nome, escrito. Um
// leitor de tela que anunciasse "imagem, Ana Carolina" logo antes de
// "Ana Carolina" leria duas vezes a mesma pessoa. Quando o avatar é o
// próprio botão, ele deixa de ser decoração e ganha nome acessível —
// daí o `rotulo` ser obrigatório junto do `aoClicar`.
import { lazy, Suspense } from "react";
import { classeDeAcento, estiloDeAcento } from "../lib/paletaPerfil";
// A inicial já existia em `helpers.js`, com o mesmo cuidado de andar por
// ponto de código (um nome começado por emoji cortado por índice devolve
// meio par substituto e vira losango). Escrever a segunda cópia aqui foi
// descuido meu; o lint pegou, porque o `RailNav` importava a de lá e
// deixou de usá-la.
import { inicialDe } from "../lib/helpers";

// ---------- o desenho da moldura desce DEPOIS ----------
// Todo avatar do app passa por aqui — o do rail, o do cabeçalho —, então
// o que este arquivo importa entra no pedaço que o navegador baixa para
// ABRIR o site, que é o número que o `orcamento.json` cobra. A arte das
// molduras cresceu (a Chama e a Sombra em canvas, a pichação da Orelhas)
// e sozinha passava esse teto.
//
// Só que ninguém precisa da moldura para ver a página: ela é enfeite em
// volta da foto, e chegar um instante depois não tira nada. Adiada, ela
// só desce quando há um avatar COM moldura na tela — e quem não tem
// moldura nenhuma nunca baixa o desenho.
const MolduraArte = lazy(() => import("./MolduraArte"));

/**
 * @param {object} props
 * @param {string|null|undefined} props.url
 * @param {string|null|undefined} props.nome
 * @param {string} props.classe  a classe da superfície; ver o comentário acima
 * @param {string|null} [props.moldura]  id de `lib/molduras.js` (Fase 2)
 * @param {string|null} [props.cor]  id de `lib/paletaPerfil.js`
 * @param {string|null} [props.corMoldura]  a cor SÓ da moldura, quando a pessoa escolheu uma
 * @param {((e: import("react").MouseEvent<HTMLButtonElement>) => void)|null} [props.aoClicar]
 *   com ele, vira `<button>`. Recebe o evento porque o mini-perfil da
 *   Etapa 9 ancora o popover no `currentTarget` — sem o nó do avatar, o
 *   cartão nasceria no meio da tela em vez de colado nele.
 * @param {string} [props.rotulo]  o nome acessível; obrigatório com `aoClicar`
 * @param {import("react").ReactNode} [props.children]  o que fica POR CIMA da foto
 * @param {boolean} [props.animarMoldura]  a moldura se mexe (só nos avatares
 *   grandes, onde ela é o destaque — ver MolduraArte.jsx)
 */
export default function Avatar({
  url,
  nome,
  classe,
  moldura = null,
  cor = null,
  corMoldura = null,
  aoClicar = null,
  rotulo = "",
  children = null,
  animarMoldura = false,
}) {
  // ---------- a moldura pinta com a cor de QUEM É DONO dela ----------
  // E fica presa a este elemento, como todo o resto da personalização:
  // um feed de dez autores tem dez molduras, e nenhuma alcança a
  // vizinha. É o mesmo mecanismo do `NomeComSelo`.
  //
  // Sem moldura o `style` é `undefined` e a classe não entra — a árvore
  // fica idêntica à de antes deste componente, que é o que o teste de
  // estrutura cobra.
  // ---------- e a moldura pode ter cor PRÓPRIA ----------
  // A `cor_destaque` pinta o app inteiro de quem visita — rail,
  // cabeçalho, barra de baixo. A moldura é um enfeite em volta de UMA
  // foto, e o dono pediu para escolher as duas separado.
  //
  // `corMoldura || cor`: nulo quer dizer "a mesma do perfil", que é como
  // era antes da coluna. Ninguém é obrigado a escolher duas vezes.
  const acento = moldura ? estiloDeAcento(corMoldura || cor) : undefined;
  // ---------- `com-moldura` é o que ANCORA o desenho ----------
  // A arte é `position: absolute`, e absoluto se mede pelo ancestral
  // posicionado mais próximo. Só o `.perfil-avatar` tinha `position:
  // relative`; nas outras superfícies (o avatar redondo das
  // Configurações, o do feed, o do rail) o desenho escapava e era medido
  // contra o PAINEL — uma moldura do tamanho da tela atravessando o
  // formulário. O dono fotografou.
  //
  // A classe vem daqui, e não de cada folha, porque quem sabe que há
  // moldura é este componente: cada superfície que ganhasse a regra por
  // conta própria seria mais uma para alguém esquecer na próxima.
  const classes = [
    classe,
    moldura ? `moldura-${moldura}` : "",
    moldura ? "com-moldura" : "",
    moldura ? classeDeAcento(corMoldura || cor) : "",
  ]
    .filter(Boolean)
    .join(" ");

  const miolo = url ? (
    // `alt=""` de propósito: a foto não acrescenta informação ao nome
    // que está escrito ao lado. Ver o comentário de `aria-hidden`.
    <img src={url} alt="" />
  ) : (
    inicialDe(nome)
  );

  // Sem moldura, nada: nem o Suspense, nem o pedido do pedaço adiado.
  const arte = moldura ? (
    <Suspense fallback={null}>
      <MolduraArte id={moldura} animar={animarMoldura} />
    </Suspense>
  ) : null;

  if (aoClicar) {
    return (
      <button
        type="button"
        className={classes}
        style={acento}
        onClick={aoClicar}
        aria-label={rotulo}
      >
        {miolo}
        {arte}
        {children}
      </button>
    );
  }

  return (
    <span className={classes} style={acento} aria-hidden="true">
      {miolo}
      {arte}
      {children}
    </span>
  );
}
