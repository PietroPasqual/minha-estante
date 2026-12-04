import { useId, useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import Capa from "../../components/Capa";
import { fmtChap, tipoDe } from "../../lib/helpers";
import { contarFiltros } from "../../lib/filtros";
import { paraRetomar } from "../../lib/retomar";
import "./retomar.css";

// ---------- a faixa "Para retomar" ----------
// Item UX 02 de `docs/VALIDACAO-UX-UI.md`. A regra (quem entra, em que
// ordem, quando some) está em `lib/retomar.js`; aqui mora o desenho.
//
// ---------- onde ela aparece ----------
// Na aba Lendo, que é onde a pergunta "o que eu continuo hoje?" é feita.
// Em Todos só quando saiu capítulo novo: ali a faixa é notícia, e sem
// notícia ela seria uma fileira a mais acima da dobra na aba que todo
// mundo abre primeiro.
//
// Some com busca, filtro, arquivo, pasta aberta ou seleção: em todos
// esses casos a pessoa já está procurando outra coisa, e uma fila que
// ignora o recorte dela mentiria sobre o que está na tela.
//
// ---------- a fila não se reordena embaixo do dedo ----------
// Marcar +1 muda o `updated_at`, e pela regra a obra subiria para a
// frente da fila no mesmo instante — o botão que a pessoa ia apertar de
// novo trocaria de lugar. É o problema que `ordem-estavel.js` resolve
// para a lista; aqui a fila é de quatro, então basta lembrar a ordem
// enquanto o CONJUNTO de obras for o mesmo.
//
// Estado, e não `useRef`: a ordem lembrada decide o que se desenha, e
// ref lida durante o desenho é o que o React proíbe. Trocar o estado no
// meio do desenho, quando o conjunto mudou, é o mesmo padrão do `capVisto`
// do Card.jsx — o React redesenha na hora, sem passar pela tela.
function useOrdemLembrada(itens) {
  const ids = itens.map((i) => i.obra.id);
  const [lembrada, setLembrada] = useState(ids);
  const mesmoConjunto = ids.length === lembrada.length && ids.every((id) => lembrada.includes(id));
  if (!mesmoConjunto) {
    setLembrada(ids);
    return itens;
  }
  return [...itens].sort((a, b) => lembrada.indexOf(a.obra.id) - lembrada.indexOf(b.obra.id));
}

// Leva ao card da obra na lista, sem abrir formulário nenhum: a faixa é
// atalho para a lista, não uma tela nova. O foco vai para o "+" do card
// (ou para o tile da grade), que é o que a pessoa veio fazer.
function irAoCard(id) {
  const alvo = document.querySelector(
    `.card[data-id="${CSS.escape(id)}"], .tile[data-id="${CSS.escape(id)}"], [data-id="${CSS.escape(id)}"]`
  );
  if (!alvo) return;
  alvo.scrollIntoView({ block: "center", behavior: "smooth" });
  const foco = alvo.matches(".tile") ? alvo : alvo.querySelector(".stepper-mais, button");
  foco?.focus({ preventScroll: true });
}

export default function ParaRetomar() {
  const obras = useStore((s) => s.obras);
  const novidades = useStore((s) => s.novidades);
  const aba = useStore((s) => s.aba);
  const busca = useStore((s) => s.busca);
  const filtroTipo = useStore((s) => s.filtroTipo);
  const tagsAtivas = useStore((s) => s.tagsAtivas);
  const notaMin = useStore((s) => s.notaMin);
  const mostrarArquivadas = useStore((s) => s.mostrarArquivadas);
  const pastaAberta = useStore((s) => s.pastaAberta);
  const carregando = useStore((s) => s.carregando);
  const selecionando = useStore((s) => s.selecionadas.length > 0);
  const mudarCap = useStore((s) => s.mudarCap);
  const idTitulo = useId();

  const itens = useMemo(() => paraRetomar(obras, novidades), [obras, novidades]);
  const ordenados = useOrdemLembrada(itens);

  const recortando =
    contarFiltros({ tipo: filtroTipo, tags: tagsAtivas, notaMin, busca }) > 0 ||
    mostrarArquivadas ||
    !!pastaAberta;
  const temNovidade = ordenados.some((i) => i.novos > 0);
  const nestaAba = aba === "lendo" || (aba === "todos" && temNovidade);
  if (carregando || selecionando || recortando || !nestaAba || !ordenados.length) return null;

  return (
    <section className="retomar" aria-labelledby={idTitulo}>
      <h3 className="retomar-titulo" id={idTitulo}>
        Para retomar
      </h3>
      <ul className="retomar-lista">
        {ordenados.map(({ obra, novos }) => {
          const t = tipoDe(obra);
          return (
            <li className={`retomar-item${novos > 0 ? " tem-novos" : ""}`} key={obra.id}>
              <button
                type="button"
                className="retomar-abrir"
                onClick={() => irAoCard(obra.id)}
                aria-label={`Ir para ${obra.name} na lista`}
              >
                <Capa
                  url={obra.cover_url}
                  nome={obra.name}
                  tipo={obra.tipo}
                  alt=""
                  baseClass="retomar-capa"
                  placeholderClassName="retomar-capa-ph display"
                />
                <span className="retomar-texto">
                  <span className="retomar-nome">{obra.name}</span>
                  <span className="retomar-cap mono">
                    {t.unidade} {fmtChap(obra.chapter)}
                    {obra.last_chapter != null ? ` / ${fmtChap(obra.last_chapter)}` : ""}
                  </span>
                  {novos > 0 && (
                    <span className="retomar-novos">
                      {novos} novo{novos > 1 ? "s" : ""}
                    </span>
                  )}
                </span>
              </button>
              <button
                type="button"
                className="retomar-mais"
                onClick={() => mudarCap(obra.id, 1)}
                aria-label={`Mais um ${t.unidadeLonga.toLowerCase()} em ${obra.name}`}
              >
                +1
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
