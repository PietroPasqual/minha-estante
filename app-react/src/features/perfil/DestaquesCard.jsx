import Capa from "../../components/Capa";
import { destaquesVisiveis } from "../../lib/destaques";

// ---------- A vitrine de destaques, só para ver ----------
// As mesmas quatro capas no perfil do dono, no de quem visita e no link
// público — um componente só, porque a tela é a mesma nos três e a regra
// de o que aparece também (ver lib/destaques.js).
//
// ---------- o bloco inteiro some quando não há escolha ----------
// E não vira "monte a sua vitrine" na tela de estranho, nem se enche
// sozinho com quatro favoritos quaisquer. Quem não escolheu não tem
// vitrine, e o perfil fica exatamente como era antes deste recurso.
//
// O `FavoritosCard` continua existindo, do jeito que sempre foi: a
// vitrine é uma coisa A MAIS, não a substituição dele.
export default function DestaquesCard({ ids, obras, aoAbrir, acao = null }) {
  const itens = destaquesVisiveis(ids, obras);
  if (!itens.length) return null;

  return (
    <section className="perfil-card perfil-destaques">
      <span className="perfil-handle alt">Destaques</span>
      {acao && <div className="perfil-destaques-acao">{acao}</div>}
      <div className="perfil-destaques-grid">
        {itens.map((o) =>
          // ---------- o dono edita; quem visita só olha ----------
          // Mesmo par do `FavoritosCard`/`PerfilAmigo`: com `aoAbrir` é
          // um botão que leva ao formulário da obra; sem ele é um `div`,
          // e não um botão desligado — um botão que não faz nada ainda
          // aparece na navegação por teclado e promete o que não cumpre.
          aoAbrir ? (
            <button
              type="button"
              className="perfil-destaque-item"
              key={o.id}
              onClick={() => aoAbrir(o)}
              title={`Editar ${o.name}`}
            >
              <Capa url={o.cover_url} nome={o.name} tipo={o.tipo} />
              <span className="perfil-destaque-nome">{o.name}</span>
            </button>
          ) : (
            <div className="perfil-destaque-item somente-ver" key={o.id}>
              <Capa url={o.cover_url} nome={o.name} tipo={o.tipo} />
              <span className="perfil-destaque-nome">{o.name}</span>
            </div>
          )
        )}
      </div>
    </section>
  );
}
