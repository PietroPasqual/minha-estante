export default function RodapePublico({ aoAjuda }) {
  if (!aoAjuda) return null;
  return (
    <footer className="publico-rodape">
      <button type="button" className="link-btn" onClick={aoAjuda}>
        Ajuda
      </button>
    </footer>
  );
}
