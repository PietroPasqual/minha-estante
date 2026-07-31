import { useEffect, useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import * as social from "../../services/socialService";
import { normalizar, fmtChap } from "../../lib/helpers";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";

// ---------- Trilha ----------
// Mostra, para cada obra que você e algum amigo têm em comum,
// quem está mais adiantado.
export default function Trilha() {
  const { user, amizades, nomes, mostrarToast } = useStore();
  const obras = useObrasAtivas();
  const [obrasAmigos, setObrasAmigos] = useState([]);
  const [carregando, setCarregando] = useState(true);

  const idsAmigos = useMemo(
    () => amizades.filter((a) => a.status === "aceita").map((a) => social.outroLado(a, user.id)),
    [amizades, user.id]
  );

  // a chave é o texto dos ids: a lista de amizades ganha identidade nova
  // a cada carregarSocial(), e como dependência do efeito fazia a trilha
  // rebuscar as estantes de todo mundo à toa
  const chave = idsAmigos.join(",");

  useEffect(() => {
    let vivo = true;
    setCarregando(true);
    social.obrasDeVarios(chave ? chave.split(",") : [])
      .then((o) => vivo && setObrasAmigos(o))
      .catch(() => vivo && mostrarToast("Não foi possível carregar a trilha."))
      .finally(() => vivo && setCarregando(false));
    return () => { vivo = false; };
  }, [chave, mostrarToast]);

  const trilhas = useMemo(() => {
    const minhas = {};
    obras.forEach((it) => { minhas[normalizar(it.name)] = it; });

    const juntas = {};
    obrasAmigos.forEach((o) => {
      const k = normalizar(o.name);
      if (!minhas[k]) return;           // só obras que EU também tenho
      (juntas[k] = juntas[k] || []).push(o);
    });

    return Object.entries(juntas)
      .map(([k, naObra]) => {
        const minha = minhas[k];
        const partes = [
          { nome: "Você", eu: true, cap: Number(minha.chapter) || 0 },
          ...naObra.map((o) => ({
            nome: (nomes[o.user_id] && nomes[o.user_id].nome) || "Leitor",
            eu: false,
            cap: Number(o.chapter) || 0,
          })),
        ].sort((a, b) => b.cap - a.cap);

        const final = Math.max(
          Number(minha.last_chapter) || 0,
          ...naObra.map((o) => Number(o.last_chapter) || 0)
        ) || null;

        return { obra: minha, partes, final };
      })
      .sort((a, b) => b.partes.length - a.partes.length);
  }, [obras, obrasAmigos, nomes]);

  if (carregando) return <div className="loading mono">carregando…</div>;

  if (!trilhas.length) {
    return (
      <p className="con-vazio">
        Nenhuma obra em comum ainda. Quando você e um amigo acompanharem a mesma
        obra, ela aparece aqui com a comparação de capítulos.
      </p>
    );
  }

  return (
    <div className="cards">
      {trilhas.map(({ obra, partes, final }) => {
        const maximo = Math.max(final || 0, ...partes.map((p) => p.cap), 1);
        const inicial = ((obra.name || "?").trim()[0] || "?").toUpperCase();
        return (
          <article className={`card st-${obra.status}`} key={obra.id}>
            <div className="trilha-head">
              {obra.cover_url
                ? <img className="cover" src={obra.cover_url} alt="" loading="lazy" />
                : <div className="cover cover-ph display" aria-hidden="true">{inicial}</div>}
              <div style={{ minWidth: 0 }}>
                <h3 className="card-title display">{obra.name}</h3>
                <div className="pasta-meta mono">
                  {partes.length} na corrida{final ? ` · 🏁 cap. ${fmtChap(final)}` : ""}
                </div>
              </div>
            </div>
            <div className="trilha-rows">
              {partes.map((p, i) => (
                <div className="trilha-row" key={p.nome + i}>
                  <span className="trilha-nome" title={p.nome}>
                    {i === 0 && p.cap > 0 ? "👑 " : ""}{p.nome}
                  </span>
                  <div className="trilha-bar">
                    <div
                      className={`trilha-fill ${p.eu ? "eu" : ""}`}
                      style={{ width: `${Math.min(100, (p.cap / maximo) * 100)}%` }}
                    />
                  </div>
                  <span className="trilha-cap mono">cap. {fmtChap(p.cap)}</span>
                </div>
              ))}
            </div>
          </article>
        );
      })}
    </div>
  );
}
