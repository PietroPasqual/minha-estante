import { EMAIL_SUPORTE, USO_ATUAL } from "../../lib/informacoesPublicas";

export default function RodapePublico({ aoAjuda }) {
  if (!aoAjuda) return null;
  return (
    <footer className="publico-rodape">
      <p className="publico-condicao">{USO_ATUAL}</p>
      <button type="button" className="link-btn" onClick={aoAjuda}>
        Ajuda
      </button>
      <a className="link-btn" href={`mailto:${EMAIL_SUPORTE}`}>
        Contato
      </a>
      <button type="button" className="link-btn" onClick={(e) => aoAjuda(e, "dados")}>
        Sobre seus dados
      </button>
    </footer>
  );
}
