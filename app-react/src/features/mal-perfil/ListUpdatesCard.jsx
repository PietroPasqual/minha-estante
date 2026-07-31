// ---------- Últimas atualizações de lista dos amigos ----------
export default function ListUpdatesCard({ atualizacoes }) {
  return (
    <section className="mal-card">
      <span className="mal-handle verde">Atividade</span>
      <h3 className="mal-section-title display">Últimas atualizações</h3>

      <div className="mal-list">
        {atualizacoes.map((item, i) => (
          <div className={`mal-list-item ${i % 2 ? "verde" : ""}`} key={item.quem + item.info}>
            <span className="mal-list-title">{item.quem} · {item.obra}</span>
            <p className="mal-list-sub mono">{item.info}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
