import { useState } from "react";
import { useCampos } from "../../../store/useCampos";
import * as perfilService from "../../../services/perfilService";
import { useObrasAtivas } from "../../../hooks/useObrasAtivas";
import { calcularStats, conquistaPorId, idsDesbloqueados } from "../../../lib/conquistas";
import { LIMITE_INSIGNIAS, alternar, insigniasEmUso, mover } from "../../../lib/insignias";
import { ICONES_CONQUISTA } from "../../../components/IconesConquista";

// ---------- As insígnias, em Configurações › Aparência ----------
// Duas listas na mesma tela, e a divisão é o ponto: em cima as
// ESCOLHIDAS, em ordem e com os botões de mover; embaixo as disponíveis,
// para ligar e desligar.
//
// Uma lista só, com as escolhidas marcadas, não daria a ORDEM — e a
// ordem importa porque só a primeira aparece em tela estreita.

// Um invólucro, e não `ICONES_CONQUISTA[nome]` espalhado em dois
// lugares: a tabela pode não ter o nome (conquista nova sem desenho), e
// um `undefined` como componente derruba a tela inteira.
const IconeDe = ({ nome }) => {
  const Icone = ICONES_CONQUISTA[nome];
  return Icone ? <Icone /> : null;
};

export default function InsigniasCard() {
  const { user, perfil, setPerfil, mostrarToast, leituras } = useCampos(
    "user",
    "perfil",
    "setPerfil",
    "mostrarToast",
    "leituras"
  );
  const obras = useObrasAtivas();
  const [salvando, setSalvando] = useState(false);
  // A última tocada, para dizer o que ela comunica a quem visita. O
  // `title` cobre o mouse; no toque não há hover, e é esta linha que diz.
  const [tocada, setTocada] = useState(null);

  const stats = calcularStats(obras, { leituras });
  const guardadas = (perfil && perfil.insignias) || [];
  // O que ESTÁ valendo. Pode ser menos que o guardado: apagar obras
  // derruba "Colecionador" e a insígnia dele some da tela sem sumir do
  // banco.
  const escolhidas = insigniasEmUso(guardadas, stats);
  const disponiveis = idsDesbloqueados(stats);

  const gravar = async (insignias) => {
    if (salvando || !user) return;
    const anterior = perfil;
    setSalvando(true);
    setPerfil({ ...perfil, insignias });
    try {
      setPerfil(await perfilService.salvarAparencia(user.id, { insignias }));
    } catch (e) {
      setPerfil(anterior);
      const semColuna =
        String(e && e.code) === "42703" || /insignias|column/i.test(String(e && e.message));
      mostrarToast(
        semColuna
          ? "As insígnias precisam da migração do banco (supabase/perfil-fase-2.sql)."
          : "Não foi possível salvar as insígnias."
      );
    } finally {
      setSalvando(false);
    }
  };

  const trocar = (id) => {
    const nova = alternar(escolhidas, id);
    // ---------- cheio avisa, e não empurra ----------
    // Empurrar a mais antiga para fora desfaria uma escolha que ninguém
    // pediu para desfazer — e em silêncio, no meio de um clique que a
    // pessoa achou que era de acrescentar.
    if (nova === null) {
      mostrarToast(`Você já escolheu ${LIMITE_INSIGNIAS} insígnias. Tire uma para pôr outra.`);
      return;
    }
    gravar(nova);
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-insignias">
        Insígnias
      </span>
      <p className="label-hint">
        Até {LIMITE_INSIGNIAS} conquistas ao lado do seu nome, no feed e para quem te vê. Em tela
        estreita aparece só a primeira — por isso a ordem importa.
      </p>

      {escolhidas.length > 0 && (
        <ol className="insignias-escolhidas">
          {escolhidas.map((id, n) => {
            const c = conquistaPorId(id);
            return (
              <li key={id} className="insignia-linha">
                <span className="insignia-emo" aria-hidden="true">
                  <IconeDe nome={c.nome} />
                </span>
                <span className="insignia-nome" title={c.desc}>
                  {c.nome}
                </span>
                {/* ---------- reordenar sem arrastar ----------
                    Arrastar não existe para quem usa teclado, e no
                    celular disputa com a rolagem da página. Dois botões
                    resolvem os dois casos, e o nome acessível diz QUAL
                    insígnia se move — "Subir" sozinho, repetido três
                    vezes na tela, não diz nada. */}
                <button
                  type="button"
                  className="icon-btn"
                  disabled={n === 0 || salvando}
                  aria-label={`Subir ${c.nome}`}
                  onClick={() => gravar(mover(escolhidas, n, n - 1))}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={n === escolhidas.length - 1 || salvando}
                  aria-label={`Descer ${c.nome}`}
                  onClick={() => gravar(mover(escolhidas, n, n + 1))}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={salvando}
                  aria-label={`Tirar ${c.nome}`}
                  onClick={() => trocar(id)}
                >
                  ✕
                </button>
              </li>
            );
          })}
        </ol>
      )}

      {disponiveis.length === 0 ? (
        <p className="label-hint">
          Você ainda não desbloqueou nenhuma conquista. Elas aparecem aqui assim que a primeira
          chegar.
        </p>
      ) : (
        <div className="chips grade-3 insignias-grade" role="group" aria-labelledby="g-insignias">
          {disponiveis.map((id) => {
            const c = conquistaPorId(id);
            const on = escolhidas.includes(id);
            return (
              <button
                key={id}
                type="button"
                className={`chip ${on ? "on" : ""}`}
                aria-pressed={on}
                disabled={salvando}
                title={c.desc}
                onClick={() => {
                  setTocada(id);
                  trocar(id);
                }}
              >
                <span className="chip-icone" aria-hidden="true">
                  <IconeDe nome={c.nome} />
                </span>
                {c.nome}
              </button>
            );
          })}
        </div>
      )}

      {tocada && conquistaPorId(tocada) && (
        <p className="label-hint" style={{ marginTop: 6 }} aria-live="polite">
          {conquistaPorId(tocada).nome}: {conquistaPorId(tocada).desc}
        </p>
      )}
    </div>
  );
}
