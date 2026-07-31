// ---------- Comentários recentes no perfil ----------
export default function CommentsCard({ comentarios }) {
  if (!comentarios.length) return null;

  return (
    <section className="mal-card">
      <span className="mal-handle">Comentários</span>
      <h3 className="mal-section-title display">Comentários</h3>

      <div className="mal-list">
        {comentarios.map((c) => (
          <div className="mal-comment" key={c.autor + c.quando}>
            <div className="mal-comment-top">
              <span className="mal-comment-autor">{c.autor}</span>
              <span className="mal-comment-quando mono">{c.quando}</span>
            </div>
            <p className="mal-comment-texto">{c.texto}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
