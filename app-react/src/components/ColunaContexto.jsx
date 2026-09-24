import { useMemo } from "react";
import Capa from "./Capa";
import CabecalhoSecao from "./CabecalhoSecao";
import { useCampos } from "../store/useCampos";
import { soAtivas } from "../lib/arquivo";
import { IconChama } from "./Icons";
import { nivelDe } from "../lib/marcos";

// ---------- A coluna de contexto ----------
// Ela só existe onde CABE, e "cabe" tem número. O piso de conforto do
// card em vista de lista está medido no `.cards` do index.css: abaixo de
// ~460px ele quebra os selos em duas linhas e cresce em altura. Com a
// coluna de 280px e o vão de 24:
//
//   1440px  container 1080  →  (1080 − 304) / 2 = 388px por card   NÃO cabe
//   1600px  container 1720  →  (1720 − 304) / 2 = 708px por card   cabe
//   1920px  container 1720  →  708px                               cabe
//
// Por isso ela entra a 1600px e não antes — e por `useTelaLarga`, que
// decide MONTAGEM. Escondê-la com `display: none` a deixaria viva num
// notebook, assinando `obras` e recalculando a cada capítulo marcado,
// para nunca aparecer.
//
// ---------- e o que ela mostra é o que já existe ----------
// Nada aqui é destino novo nem dado inventado. "Continuar" é a lista de
// obras em andamento que a estante já tem, ordenada pelo mesmo critério
// do modo "Recentes"; o `+1` chama o mesmo `mudarCap` do card. A
// sequência é a mesma do cabeçalho e do Perfil.
//
// Se não houver obra em andamento, a coluna inteira não é desenhada: uma
// coluna vazia ao lado da estante é pior que nenhuma coluna — ela ocupa
// 280px para dizer que não tem nada a dizer.
export default function ColunaContexto() {
  const { obras, mudarCap, streak, abrirForm } = useCampos(
    "obras",
    "mudarCap",
    "streak",
    "abrirForm"
  );

  const emAndamento = useMemo(
    () =>
      soAtivas(obras)
        .filter((o) => o.status === "lendo")
        // O mesmo `updated_at` decrescente do modo "Recentes" da estante
        // (ver `lib/filtros.js`): a obra que a pessoa mexeu por último é
        // a que ela mais provavelmente vai mexer de novo.
        .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
        .slice(0, 4),
    [obras]
  );

  if (!emAndamento.length) return null;

  return (
    // `aside` e não `div`: para o leitor de tela ela é conteúdo
    // complementar ao lado do principal, e é exatamente isso que ela é.
    <aside className="coluna-contexto" aria-label="Contexto da estante">
      <CabecalhoSecao titulo="Continuar" nivel={2} />
      <ul className="ctx-lista">
        {emAndamento.map((o) => (
          <li key={o.id} className="ctx-item">
            {/* O título é o botão, e não um `<a>`: não há rota por obra —
                abrir uma obra é abrir o formulário dela, que é o mesmo
                caminho do lápis no card. */}
            <button className="ctx-obra" onClick={() => abrirForm(o)}>
              <Capa url={o.cover_url} nome={o.name} className="ctx-capa" />
              <span className="ctx-txt">
                <strong>{o.name}</strong>
                <span className="ctx-prog mono">
                  {o.chapter || 0}
                  {o.last_chapter !== null && o.last_chapter !== undefined
                    ? ` / ${o.last_chapter}`
                    : ""}
                </span>
              </span>
            </button>
            {/* O `+1` é o mesmo `mudarCap` do card, e por isso não há
                animação nenhuma no caminho dele: marcar progresso é a
                ação mais repetida do app e não pode esperar transição. */}
            <button
              className="ctx-mais"
              onClick={() => mudarCap(o.id, +1)}
              aria-label={`Avançar um em ${o.name}`}
            >
              +1
            </button>
          </li>
        ))}
      </ul>

      {/* Com `data-nivel`, como toda chama do app: a mesma sequência
          não pode ter uma cor no cabeçalho e outra aqui. A primeira
          versão deixava esta coluna fora dos degraus para não competir
          com a lista acima; o pedido depois foi que CADA chama
          acompanhasse a sequência, e a chama aqui continua a 18px, no
          rodapé — o degrau muda a cor dela, não o tamanho. */}
      {streak.atual > 0 && (
        <p className="ctx-streak com-chama" data-nivel={nivelDe(streak.atual)}>
          <span className={`chama ${streak.hojeLido ? "aceso" : ""}`} aria-hidden="true">
            <IconChama />
          </span>
          {streak.atual === 1 ? "1 dia seguido" : `${streak.atual} dias seguidos`}
        </p>
      )}
    </aside>
  );
}
