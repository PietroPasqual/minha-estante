// ---------- Rodapé simplificado: links sociais e do site ----------
export default function SimplifiedFooter({ linksSociais, linksSite }) {
  return (
    <footer className="mal-footer">
      <div className="mal-footer-col">
        <h4>Social</h4>
        {linksSociais.map((l) => (
          <a href={l.href} key={l.label} target="_blank" rel="noopener noreferrer">{l.label}</a>
        ))}
      </div>
      <div className="mal-footer-col">
        <h4>Site</h4>
        {linksSite.map((l) => (
          <a href={l.href} key={l.label}>{l.label}</a>
        ))}
      </div>
    </footer>
  );
}
