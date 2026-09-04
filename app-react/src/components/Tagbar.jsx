import { useCampos } from "../store/useCampos";
import { contarFiltros } from "../lib/filtros";
import { TIPOS } from "../lib/helpers";

// ---------- O que está filtrando agora ----------
// Esta barra era um PAINEL: um botão "Filtros (12 tags)" que abria a
// lista inteira de tags, mais o seletor de nota mínima e o alternador
// E/OU. Ela fazia duas coisas ao mesmo tempo — escolher filtro e mostrar
// filtro escolhido — e a segunda ficava soterrada pela primeira: com o
// painel aberto, as tags marcadas eram três chips escuros no meio de
// trinta claros.
//
// Escolher mudou de lugar: foi para a `FiltrosCamada`, junto do tipo de
// mídia e da ordenação, que moravam em dois `<select>` do outro lado da
// barra. O que sobra aqui é a metade que faltava — o ESTADO, sempre
// visível, sempre removível com um toque.
//
// ---------- e por que todo filtro vira chip, não só as tags ----------
// O tipo de mídia e a nota mínima ficavam dentro de `<select>`, e um
// `<select>` fechado é um filtro invisível: quem escolheu "só mangá" na
// semana passada abre o app, vê 40 obras de 300 e não tem como saber por
// quê. A busca tem o mesmo problema depois que ela virou camada — o
// termo digitado some da tela junto com a folha.
//
// Com todos como chip, o estado do filtro nunca fica escondido, e desligar
// qualquer um deles é um toque no ✕ em vez de uma caçada pelo controle
// que o ligou.
//
// Sem filtro nenhum, a barra não é desenhada: uma linha vazia dizendo
// "nenhum filtro" é ruído — o próprio conteúdo da estante já diz isso.
export default function Tagbar() {
  const {
    tagsAtivas,
    alternarTag,
    notaMin,
    setNotaMin,
    limparFiltros,
    filtroTipo,
    setFiltroTipo,
    busca,
    setBusca,
  } = useCampos(
    "tagsAtivas",
    "alternarTag",
    "notaMin",
    "setNotaMin",
    "limparFiltros",
    "filtroTipo",
    "setFiltroTipo",
    "busca",
    "setBusca"
  );

  const ativos = contarFiltros({ tipo: filtroTipo, tags: tagsAtivas, notaMin, busca });
  if (!ativos) return null;

  // Um chip por filtro ligado. O `✕` não é decoração: o chip inteiro é o
  // botão que desliga aquele filtro, e o nome acessível diz isso por
  // extenso — "Remover o filtro …" —, porque "mangá ✕" sozinho não
  // explica o que o toque vai fazer.
  const chip = (chave, rotulo, desligar) => (
    <button
      type="button"
      key={chave}
      className="tagchip on"
      onClick={desligar}
      aria-label={`Remover o filtro ${rotulo}`}
    >
      {rotulo} <span aria-hidden="true">✕</span>
    </button>
  );

  return (
    <div className="tagbar" id="tagbar" aria-label="Filtros ativos">
      {busca.trim() && chip("busca", `"${busca.trim()}"`, () => setBusca(""))}
      {filtroTipo && chip("tipo", TIPOS[filtroTipo]?.label || filtroTipo, () => setFiltroTipo(""))}
      {tagsAtivas.map((t) => chip(`tag-${t}`, `#${t}`, () => alternarTag(t)))}
      {notaMin > 0 && chip("nota", `★ ${notaMin}+`, () => setNotaMin(0))}

      {/* Só com dois ou mais: com um filtro só, "limpar 1 filtro" é o
          mesmo toque que o ✕ do chip ao lado, com o dobro de palavras. */}
      {ativos > 1 && (
        <button type="button" className="tagchip tagchip-limpar" onClick={limparFiltros}>
          ✕ limpar {ativos} filtros
        </button>
      )}
    </div>
  );
}
