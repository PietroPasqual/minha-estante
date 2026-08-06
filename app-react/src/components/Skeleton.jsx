// ---------- Esqueleto de carregamento ----------
// Blocos animados no lugar dos cards enquanto os dados não chegam.
export default function Skeleton({ n = 3 }) {
  return (
    <div className="cards" aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <div className="skel" key={i} />
      ))}
    </div>
  );
}
