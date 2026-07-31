import { useState } from "react";

// ---------- Favoritos: personagens e pessoas em abas ----------
export default function FavoritesTabsCard({ personagens, pessoas }) {
  const [aba, setAba] = useState("personagens");
  const lista = aba === "personagens" ? personagens : pessoas;

  return (
    <section className="mal-card">
      <span className="mal-handle verde">Favoritos</span>
      <h3 className="mal-section-title display">Favoritos</h3>

      <div className="mal-tabs">
        <button
          className={`mal-tab ${aba === "personagens" ? "ativa" : ""}`}
          onClick={() => setAba("personagens")}
        >
          Personagens
        </button>
        <button
          className={`mal-tab ${aba === "pessoas" ? "ativa" : ""}`}
          onClick={() => setAba("pessoas")}
        >
          Pessoas
        </button>
      </div>

      {lista.length === 0 ? (
        <p className="mal-empty">Nenhuma pessoa favoritada ainda.</p>
      ) : (
        <div className="mal-avatar-grid">
          {lista.map((item) => (
            <div className="mal-avatar-item" key={item.nome}>
              <div className="mal-avatar-circle" aria-hidden="true">{item.ini}</div>
              <span className="mal-avatar-nome">{item.nome}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
