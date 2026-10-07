import { useEffect, useRef, useState } from "react";
import { prepararImportacao, resumoDaImportacao } from "../../lib/importar";
import { statusLabel, tipoDe } from "../../lib/helpers";

// Entradas fictícias no mesmo formato dos importadores. Nenhum arquivo,
// usuário externo ou serviço é consultado na demonstração.
const LISTA_EXEMPLO = [
  { titulo: "Berserk", tipo: "manga", statusExterno: "CURRENT", progresso: 100, total: 364 },
  { titulo: "Frieren", tipo: "anime", statusExterno: "CURRENT", progresso: 8, total: 28 },
  { titulo: "Mob Psycho 100", tipo: "anime", statusExterno: "COMPLETED", progresso: 12, total: 12 },
];

export default function DemonstracaoImportacao({ obras, aoImportar }) {
  const [fase, setFase] = useState("inicio");
  const [previa, setPrevia] = useState(null);
  const [marcadas, setMarcadas] = useState(() => new Set());
  const [fim, setFim] = useState(null);
  const etapa = useRef(null);
  useEffect(() => {
    if (fase !== "inicio") etapa.current?.focus();
  }, [fase]);

  const verPrevia = () => {
    const preparada = prepararImportacao(LISTA_EXEMPLO, obras);
    setPrevia(preparada);
    setMarcadas(new Set(preparada.novas.map((_, i) => i)));
    setFase("previa");
  };
  const importar = () => {
    const escolhidas = previa.novas.filter((_, i) => marcadas.has(i));
    if (!escolhidas.length) return;
    const resultado = aoImportar(escolhidas.map((item) => item.entrada));
    setFim({ ...resultado, duplicadas: resultado.duplicadas + previa.duplicadas.length });
    setFase("fim");
  };

  return (
    <details className="demo-importar">
      <summary>Experimentar importação de lista</summary>
      <div className="demo-importar-conteudo">
        <h3 ref={etapa} tabIndex={-1}>
          {fase === "inicio"
            ? "Sua lista vem com você"
            : fase === "previa"
              ? "Confira antes de importar"
              : "Resultado da simulação"}
        </h3>
        <p className="demo-aviso">
          Simulação com dados fictícios. Só a estante de exemplo desta tela será alterada.
        </p>
        {fase === "inicio" && (
          <>
            <p>
              Na sua conta, importe do AniList pelo nome de usuário de uma lista pública, ou do
              MyAnimeList por arquivo XML ou XML.gz. Você confere a prévia e escolhe o que entra.
            </p>
            <button type="button" className="btn-primary" onClick={verPrevia}>
              Ver prévia de exemplo
            </button>
          </>
        )}
        {fase === "previa" && (
          <>
            {previa.novas.length > 0 ? (
              <fieldset className="demo-importar-selecao">
                <legend>Escolha as obras para a demonstração</legend>
                <button
                  type="button"
                  className="link-btn"
                  onClick={() =>
                    setMarcadas(
                      marcadas.size === previa.novas.length
                        ? new Set()
                        : new Set(previa.novas.map((_, i) => i))
                    )
                  }
                >
                  {marcadas.size === previa.novas.length ? "Desmarcar todas" : "Marcar todas"}
                </button>
                {previa.novas.map(({ obra }, i) => {
                  const midia = tipoDe(obra);
                  return (
                    <label className="demo-importar-item" key={obra.name}>
                      <input
                        type="checkbox"
                        checked={marcadas.has(i)}
                        onChange={() =>
                          setMarcadas((atuais) => {
                            const novas = new Set(atuais);
                            if (novas.has(i)) novas.delete(i);
                            else novas.add(i);
                            return novas;
                          })
                        }
                      />
                      <span>
                        {obra.name}
                        <span className="demo-importar-meta">
                          {midia.label} · {statusLabel(obra, obra.status)} · {midia.unidadeLonga}{" "}
                          {obra.chapter} de {obra.last_chapter}
                        </span>
                      </span>
                    </label>
                  );
                })}
                <p role="status" className="demo-aviso">
                  {marcadas.size} {marcadas.size === 1 ? "obra selecionada" : "obras selecionadas"}.
                </p>
              </fieldset>
            ) : (
              <p>Todas as obras desta lista já estão na demonstração. Nada a importar.</p>
            )}
            {previa.duplicadas.length > 0 && (
              <div className="demo-importar-duplicadas">
                <h4>Já estão na estante</h4>
                <p>Estas obras serão ignoradas. Seu progresso atual será mantido.</p>
                <ul>
                  {previa.duplicadas.map(({ obra }) => (
                    <li key={obra.name}>{obra.name}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="demo-importar-acoes">
              <button type="button" className="btn-ghost" onClick={verPrevia}>
                Atualizar prévia
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={marcadas.size === 0}
                onClick={importar}
              >
                Importar {marcadas.size} {marcadas.size === 1 ? "exemplo" : "exemplos"}
              </button>
            </div>
          </>
        )}
        {fase === "fim" && (
          <>
            <p role="status" className="demo-importar-resumo">
              {resumoDaImportacao(fim)}
            </p>
            <p>
              {fim.criadas > 0
                ? "Os novos exemplos estão na estante, com o progresso e o status da lista."
                : "Nenhuma obra nova foi adicionada. O progresso das obras existentes foi mantido."}
            </p>
            <p className="demo-aviso">
              Em uma importação real, o resumo também informa se alguma obra falhou. As que falharem
              podem ser adicionadas manualmente; as demais ficam na sua estante.
            </p>
            <button type="button" className="btn-ghost" onClick={verPrevia}>
              Conferir a lista novamente
            </button>
          </>
        )}
      </div>
    </details>
  );
}
