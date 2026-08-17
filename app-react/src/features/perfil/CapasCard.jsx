import { useMemo } from "react";
import { useStore } from "../../store/useStore";
import { IconImagem } from "../../components/Icons";
import { semCapa, porTipo } from "../../lib/capas";

// ---------- Capas ausentes ou quebradas ----------
// Ilha independente dentro de Configurações, vizinha do Importar e por
// causa dele: quem acabou de trazer obras de outro site é justamente
// quem pode ter capa ausente ou uma URL antiga que já não carrega.
//
// ---------- por que aqui, e não um botão na estante ----------
// Não é uma ação do dia a dia — é o conserto de uma importação. Um botão
// na barra da estante ficaria à vista para sempre depois de servir uma
// vez, e a barra já perdeu botão por menos (ver o de conferir
// novidades, que virou automático).
export default function CapasCard() {
  const obras = useStore((s) => s.obras);
  const capasQuebradas = useStore((s) => s.capasQuebradas);
  const preenchendo = useStore((s) => s.preenchendoCapas);
  const preencherCapas = useStore((s) => s.preencherCapas);
  const pararDePreencherCapas = useStore((s) => s.pararDePreencherCapas);
  const pararCapas = useStore((s) => s.pararCapas);

  // A conta corre sobre a estante inteira e muda a cada capa gravada no
  // fim do lote. `useMemo` porque `semCapa` varre tudo, e o cartão
  // redesenha a cada passo da barra.
  const faltando = useMemo(
    () => semCapa(obras, capasQuebradas),
    [obras, capasQuebradas]
  );
  const tipos = useMemo(
    () => porTipo(obras, capasQuebradas),
    [obras, capasQuebradas]
  );

  // ---------- a estimativa é honesta, e por isso está aqui ----------
  // 350ms por obra é a pausa que o `buscarCapasDe` faz para não esbarrar
  // no limite das APIs públicas. Com 700 obras isso dá quatro minutos, e
  // quem aperta sem saber disso acha que travou. O número é arredondado
  // para cima: prometer 4 e levar 5 é pior que prometer 5.
  const minutos = Math.ceil((faltando.length * 0.35) / 60);

  if (preenchendo) {
    const { feitas, total, nome } = preenchendo;
    return (
      <div className="field">
        <span className="rotulo-grupo" id="g-capas">
          Procurando capas <span className="label-hint">(não feche o app)</span>
        </span>
        <p className="import-andamento">
          {feitas} de {total}
        </p>
        {/* O nome da obra da vez: sem ele a barra é um número que sobe,
            e não dá para saber se travou numa obra ou se está andando. */}
        {nome && <div className="fetch-hint">{nome}</div>}
        <div className="backup-row" role="group" aria-labelledby="g-capas">
          <button
            type="button"
            className="btn-fetch"
            onClick={pararDePreencherCapas}
            disabled={pararCapas}
          >
            {pararCapas ? "Parando…" : "Parar"}
          </button>
        </div>
        {/* Parar assusta menos quando se sabe que nada se perde. */}
        <div className="fetch-hint" style={{ marginTop: 6 }}>
          As capas já encontradas são salvas mesmo se você parar.
        </div>
      </div>
    );
  }

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-capas">
        Capas ausentes ou quebradas{" "}
        <span className="label-hint">
          {faltando.length === 0
            ? "(nenhuma)"
            : `(${faltando.length} ${faltando.length === 1 ? "obra" : "obras"})`}
        </span>
      </span>
      <div className="backup-row" role="group" aria-labelledby="g-capas">
        <button
          type="button"
          className="btn-fetch"
          onClick={preencherCapas}
          disabled={faltando.length === 0}
        >
          <IconImagem /> Procurar capas
        </button>
      </div>
      <div className="fetch-hint" style={{ marginTop: 6 }}>
        {faltando.length === 0 ? (
          "Todas as obras da sua estante têm uma capa funcionando."
        ) : (
          <>
            Procura nas mesmas bases do botão 🔎 do formulário, uma obra por vez. Leva cerca de{" "}
            {minutos} {minutos === 1 ? "minuto" : "minutos"} e dá para parar no meio.
            {/* Os tipos importam para calibrar a expectativa: mangá e
                anime quase sempre acham, livro depende da Open Library
                ter a edição. Dizer só "120 obras" esconde isso. */}
            {tipos.length > 0 && (
              <> Para recuperar hoje: {tipos.map((t) => `${t.n} de ${t.label}`).join(", ")}.</>
            )}
          </>
        )}
      </div>
    </div>
  );
}
