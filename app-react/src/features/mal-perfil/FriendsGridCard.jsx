import { IconChatBalao } from "../../components/Icons";

// ---------- Amigos: cartões compactos com ações sociais ----------
export default function FriendsGridCard({ amigos }) {
  return (
    <section className="mal-card">
      <span className="mal-handle">Amigos</span>
      <h3 className="mal-section-title display">Amigos</h3>

      <div className="mal-friends">
        {amigos.map((amigo) => (
          <div className="mal-friend-card" key={amigo.nome}>
            <div className="mal-avatar-circle" aria-hidden="true" style={{ width: 42, height: 42, fontSize: 12 }}>
              {amigo.ini}
            </div>
            <div className="mal-friend-info">
              <span className="mal-friend-nome">{amigo.nome}</span>
            </div>
            <div className="mal-friend-actions">
              <button className="mal-pill social">Ver estante</button>
              <button className="mal-pill" aria-label={`Conversar com ${amigo.nome}`}>
                <IconChatBalao />
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
