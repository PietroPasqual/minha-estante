import { useMemo, useState } from "react";
import Modal from "./Modal";
import { useStore } from "../store/useStore";
import { filtrar, andar } from "../lib/paleta";
import { TIPOS } from "../lib/helpers";

// ---------- Paleta de comandos (⌘K) ----------
// O atalho que só um computador tem: abrir, digitar o nome da obra, dar
// Enter. Cobre de uma vez o que hoje está espalhado entre a busca, as
// abas, o botão de visualização e o menu "⋯ Mais".
//
// ---------- por que ela não briga com o visual do app ----------
// É uma superfície que só existe quando chamada: com a paleta fechada,
// nenhum pixel do app muda. Foi o argumento que a escolheu entre as
// referências de PC — todas as outras pediam para trocar a estética
// (escuro, vidro, degradê) de telas que ficam abertas o dia inteiro.
//
// ---------- o que ela reaproveita ----------
// O `Modal` inteiro: trava de foco, ESC, clique fora e devolução do foco
// a quem abriu. Uma paleta escrita do zero repetiria essas quatro coisas
// — e a devolução de foco é justamente a que se esquece.
//
// Sem `cmdk` e sem biblioteca: a regra está em lib/paleta.js e o resto é
// um `<input>` com uma `<ul>`.
//
// ---------- só no PC ----------
// Quem monta é a HomePage, atrás do `useTelaLarga`. No celular não há
// teclado físico para o atalho, e o `.bottom-nav` já é o caminho curto —
// montar aqui só assinaria a loja para nunca aparecer.

// Os comandos, na ordem em que aparecem com o campo vazio — que é a
// ordem em que alguém os descobre. Os três primeiros são os que o menu
// "⋯ Mais" esconde atrás de um clique.
function useComandos(fechar) {
  const abrirForm = useStore((s) => s.abrirForm);
  const abrirStats = useStore((s) => s.abrirStats);
  const abrirRoleta = useStore((s) => s.abrirRoleta);
  const setView = useStore((s) => s.setView);
  const setSecao = useStore((s) => s.setSecao);
  const abrirPerfil = useStore((s) => s.abrirPerfil);

  return useMemo(() => {
    // `fechar` antes de agir, e não depois: metade destes comandos abre
    // outro modal, e fechar a paleta DEPOIS levaria o foco de volta para
    // um campo que já saiu da tela.
    const cmd = (id, rotulo, executar) => ({
      tipo: "comando",
      id,
      rotulo,
      executar: () => {
        fechar();
        executar();
      },
    });

    return [
      cmd("nova", "Nova obra", () => abrirForm(null)),
      cmd("stats", "Estatísticas", abrirStats),
      cmd("sortear", "Sortear o que ler", abrirRoleta),
      cmd("lista", "Ver em lista", () => setView("lista")),
      cmd("grade", "Ver em grade", () => setView("grade")),
      cmd("compacto", "Ver em compacto", () => setView("compacto")),
      cmd("estante", "Ir para a estante", () => setSecao("lib")),
      cmd("social", "Ir para o social", () => setSecao("social")),
      cmd("perfil", "Ir para o perfil", abrirPerfil),
    ];
  }, [fechar, abrirForm, abrirStats, abrirRoleta, setView, setSecao, abrirPerfil]);
}

export default function PaletaComandos({ onClose }) {
  const obras = useStore((s) => s.obras);
  const abrirForm = useStore((s) => s.abrirForm);
  const [termo, setTermo] = useState("");
  const [escolhido, setEscolhido] = useState(0);

  const comandos = useComandos(onClose);
  const itens = useMemo(() => filtrar({ termo, obras, comandos }), [termo, obras, comandos]);

  // O índice vive preso ao tamanho da lista: a lista muda a cada tecla, e
  // um índice sobrando da lista anterior aponta para o vazio.
  const alvo = itens.length ? Math.min(escolhido, itens.length - 1) : 0;

  const executar = (item) => {
    if (!item) return;
    if (item.tipo === "comando") {
      item.executar();
      return;
    }
    // Obra: abre a ficha dela, que é o que "ir para uma obra" significa
    // num app onde a obra não tem página própria.
    onClose();
    abrirForm(item.obra);
  };

  const noTeclado = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setEscolhido(andar(alvo, e.key === "ArrowDown" ? 1 : -1, itens.length));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      executar(itens[alvo]);
    }
    // ESC não é tratado aqui: é o `Modal` quem fecha, e duplicar levaria
    // as duas metades a divergir.
  };

  return (
    <Modal onClose={onClose} className="paleta" rotulo="Buscar e comandos">
      <input
        className="paleta-campo"
        type="text"
        value={termo}
        onChange={(e) => {
          setTermo(e.target.value);
          setEscolhido(0);
        }}
        onKeyDown={noTeclado}
        placeholder="Buscar obra ou comando…"
        aria-label="Buscar obra ou comando"
        autoFocus
        autoComplete="off"
        // A lista muda embaixo do campo enquanto se digita; sem isto o
        // leitor de tela anuncia só o que foi digitado, e a pessoa não
        // tem como saber que existe uma lista, nem o que está escolhido.
        role="combobox"
        aria-expanded={itens.length > 0}
        aria-controls="paleta-lista"
        aria-activedescendant={itens.length ? `paleta-item-${alvo}` : undefined}
      />

      {itens.length === 0 ? (
        <p className="paleta-vazio">Nada com esse nome.</p>
      ) : (
        <ul className="paleta-lista" id="paleta-lista" role="listbox">
          {itens.map((item, i) => (
            <li
              key={`${item.tipo}-${item.id}`}
              id={`paleta-item-${i}`}
              role="option"
              aria-selected={i === alvo}
              className={`paleta-item ${i === alvo ? "on" : ""}`}
            >
              {/* botão de verdade, e não `onClick` no `<li>`: o mouse e o
                  teclado precisam do mesmo caminho, e o Tab do `Modal` só
                  enxerga elemento focável */}
              <button
                type="button"
                onClick={() => executar(item)}
                onMouseEnter={() => setEscolhido(i)}
              >
                <span className="paleta-rotulo">{item.rotulo}</span>
                {/* Só a obra ganha etiqueta, e ela é o TIPO. Escrever
                    "comando" nas outras era a mesma palavra repetida nove
                    vezes na tela de campo vazio, sem separar nada — a
                    ausência de etiqueta já diz que a linha é comando, e
                    o tipo é a informação que ajuda a escolher entre duas
                    obras de nome parecido. */}
                {item.tipo === "obra" && (
                  <span className="paleta-tag mono">
                    {(TIPOS[item.obra.tipo] || TIPOS.manga).label}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
