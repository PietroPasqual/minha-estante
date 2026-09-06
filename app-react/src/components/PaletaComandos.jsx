import { useMemo, useState } from "react";
import Modal from "./Modal";
import { useStore } from "../store/useStore";
import { useCampos } from "../store/useCampos";
import { traduzir } from "../lib/i18n";
import { comandosDaPaleta, filtrarPaleta } from "../lib/paleta";

// ---------- A paleta de comandos ----------
// Um campo e uma lista. Digitar filtra obras pelo nome e comandos pelo
// rótulo; ↑↓ escolhem, Enter executa, ESC fecha.
//
// ---------- por que ela não muda um pixel do app ----------
// É a única superfície nova do documento nº 3 que não briga com a
// identidade visual, e o motivo é simples: ela não existe enquanto está
// fechada. Nada no app encolhe, se desloca ou ganha borda por causa
// dela — o custo visual é zero e o ganho é para quem usa todo dia.
//
// ---------- o que ela substitui ----------
// Nada. Ela é atalho, não caminho novo: tudo aqui continua alcançável
// pelo cabeçalho, pela barra e pelo menu "⋯ Mais". Um atalho que fosse a
// ÚNICA porta seria um recurso escondido — e quem nunca descobre o ⌘K
// perderia o app.
//
// A lista e os comandos moram em `lib/paleta.js`, puros. Aqui só há
// desenho, teclado e a ponte com a loja.
export default function PaletaComandos() {
  const { obras, idioma, fecharPaleta, irParaObra } = useCampos(
    "obras",
    "idioma",
    "fecharPaleta",
    "irParaObra"
  );
  const t = (texto) => traduzir(idioma, texto);

  const [termo, setTermo] = useState("");
  const [marcado, setMarcado] = useState(0);

  // As ações da loja são estáveis em Zustand, então a lista só é refeita
  // quando o idioma muda. Pegar por `getState()` em vez de assinar os
  // nove campos evita redesenhar a paleta a cada toast que passar.
  const comandos = useMemo(
    () => comandosDaPaleta(useStore.getState(), (x) => traduzir(idioma, x)),
    [idioma]
  );
  const itens = useMemo(() => filtrarPaleta({ termo, obras, comandos }), [termo, obras, comandos]);

  // O índice é preso na LEITURA, e não num efeito que corrige o estado.
  // A lista encolhe por dois caminhos — a tecla digitada e a estante
  // mudando sozinha (tempo real) —, e só o primeiro passa por um
  // manipulador nosso. Preso aqui, o marcado nunca aponta para fora.
  const indice = itens.length ? Math.min(marcado, itens.length - 1) : 0;

  const digitar = (v) => {
    setTermo(v);
    // volta ao topo a cada tecla: com o marcado parado no quinto item, a
    // lista muda embaixo dele e o Enter executa o que ninguém escolheu
    setMarcado(0);
  };

  const executar = (item) => {
    if (!item) return;
    // `irParaObra` fecha a paleta por dentro — ele já mexe em meia dúzia
    // de campos e fechar num `set` só evita um quadro com a estante nova
    // atrás da paleta ainda aberta.
    if (item.tipo === "obra") {
      irParaObra(item.obra);
      return;
    }
    // Comando: fecha ANTES de executar, porque três deles abrem outro
    // modal. Na ordem inversa, o novo modal nasceria embaixo desta.
    fecharPaleta();
    item.comando.executar();
  };

  const teclado = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setMarcado(Math.min(indice + 1, itens.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setMarcado(Math.max(indice - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      executar(itens[indice]);
    }
  };

  // Rola o item marcado para dentro da caixa. `scrollIntoView` não existe
  // no jsdom, e sem a guarda todo teste que aperta a seta quebraria.
  const aoMarcar = (el) => {
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" });
  };

  return (
    <Modal onClose={fecharPaleta} className="paleta medio" rotulo={t("Paleta de comandos")}>
      {/* combobox de verdade: o foco NUNCA sai do campo, e quem lê tela
          fica sabendo qual opção está marcada pelo `aria-activedescendant`.
          Mover o foco para a lista quebraria o digitar-e-filtrar, que é
          o ponto inteiro da paleta. */}
      <input
        className="paleta-campo"
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls="paleta-lista"
        aria-activedescendant={itens.length ? `paleta-${itens[indice].chave}` : undefined}
        aria-label={t("Buscar obra ou comando")}
        placeholder={t("Buscar obra ou comando…")}
        value={termo}
        onChange={(e) => digitar(e.target.value)}
        onKeyDown={teclado}
        autoFocus
        autoComplete="off"
        spellCheck="false"
      />

      {itens.length === 0 ? (
        <p className="paleta-vazio mono">{t("Nada com esse nome.")}</p>
      ) : (
        <ul className="paleta-lista" id="paleta-lista" role="listbox" aria-label={t("Resultados")}>
          {itens.map((item, i) => (
            // eslint-disable-next-line jsx-a11y/click-events-have-key-events
            <li
              key={item.chave}
              id={`paleta-${item.chave}`}
              role="option"
              aria-selected={i === indice}
              className={`paleta-item ${i === indice ? "marcado" : ""}`}
              ref={i === indice ? aoMarcar : null}
              // o teclado inteiro está no campo acima (padrão combobox):
              // a opção não recebe foco, então não há tecla para tratar
              // nela — o clique do mouse é o outro caminho, e é este
              onClick={() => executar(item)}
              onMouseMove={() => setMarcado(i)}
            >
              <span className="paleta-rotulo">{item.rotulo}</span>
              <span className="paleta-tipo mono" aria-hidden="true">
                {item.tipo === "obra" ? t("obra") : t("comando")}
              </span>
            </li>
          ))}
        </ul>
      )}

      {/* As teclas ficam à vista porque a paleta é descoberta por acaso:
          quem chegou aqui pelo ⌘K não tem por que adivinhar o resto. */}
      <p className="paleta-dica mono" aria-hidden="true">
        ↑↓ {t("escolher")} · ↵ {t("abrir")} · esc {t("fechar")}
      </p>
    </Modal>
  );
}
