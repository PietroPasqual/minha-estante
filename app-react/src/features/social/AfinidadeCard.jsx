import { useMemo } from "react";
import { useCampos } from "../../store/useCampos";
import { afinidadeEntre } from "../../lib/afinidade";
import Capa from "../../components/Capa";

// Quantas capas a vitrine "em comum" mostra. Quatro é o que a vitrine
// de destaques já usa, e reaproveita o desenho dela inteiro.
const CAPAS = 4;

// ---------- vocês dois ----------
// O bloco de afinidade do perfil de um amigo. A conta mora em
// lib/afinidade.js; aqui é só a frase e as capas.
//
// Some quando não há nada em comum: "0 obras em comum" é uma frase que
// não ajuda ninguém e ainda soa como sentença.
export default function AfinidadeCard({ obrasDele, nome }) {
  const { obras } = useCampos("obras");
  const a = useMemo(() => afinidadeEntre(obras, obrasDele), [obras, obrasDele]);
  if (!a.pares.length) return null;

  const destaque = (a.favoritas.length ? a.favoritas : a.pares).slice(0, CAPAS);
  const frases = [
    `${a.pares.length} ${a.pares.length === 1 ? "obra em comum" : "obras em comum"}`,
    a.favoritas.length
      ? `${a.favoritas.length} ${a.favoritas.length === 1 ? "favorita" : "favoritas"} de vocês dois`
      : null,
  ].filter(Boolean);

  return (
    <section className="perfil-card perfil-afinidade">
      <span className="perfil-handle alt">Vocês dois</span>
      <p className="perfil-afinidade-resumo">{frases.join(" · ")}</p>
      {a.sintonia !== null && (
        <p className="perfil-afinidade-sintonia">
          Sintonia de notas: <strong>{a.sintonia}%</strong>
          <span className="label-hint"> em {a.notasEmComum} obras que os dois avaliaram</span>
        </p>
      )}
      {a.amamJuntos.length > 0 && (
        <p className="label-hint">
          Os dois deram 10 para{" "}
          {a.amamJuntos
            .map((p) => p.dele.name)
            .slice(0, 3)
            .join(", ")}
          {a.amamJuntos.length > 3 ? ` e mais ${a.amamJuntos.length - 3}` : ""}.
        </p>
      )}
      <div className="perfil-destaques-grid" aria-label={`Obras em comum com ${nome}`}>
        {destaque.map(({ dele }) => (
          <div className="perfil-destaque-item somente-ver" key={dele.id}>
            <Capa url={dele.cover_url} nome={dele.name} tipo={dele.tipo} />
            <span className="perfil-destaque-nome">{dele.name}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
