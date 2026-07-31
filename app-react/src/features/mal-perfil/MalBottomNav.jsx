import { useState } from "react";
import { IconLivroFechado, IconPessoas, IconPerfil } from "../../components/Icons";

// ---------- Navegação inferior: Estante, Social, Perfil ----------
export default function MalBottomNav() {
  const [ativo, setAtivo] = useState("perfil");

  const itens = [
    { chave: "estante", label: "Estante", Icone: IconLivroFechado },
    { chave: "social", label: "Social", Icone: IconPessoas },
    { chave: "perfil", label: "Perfil", Icone: IconPerfil },
  ];

  return (
    <nav className="mal-bottomnav" aria-label="Navegação principal">
      {itens.map(({ chave, label, Icone }) => (
        <button
          key={chave}
          className={`mal-bnav-item ${ativo === chave ? "ativo" : ""}`}
          onClick={() => setAtivo(chave)}
        >
          <Icone />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
