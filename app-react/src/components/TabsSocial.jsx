import { useStore } from "../store/useStore";
import { IconPessoas, IconPessoas3, IconRota, IconChatBalao } from "./Icons";

// ---------- Abas sociais ----------
// Ficam sempre visíveis (inclusive no PC, onde não existe barra
// inferior). Clicar em uma delas troca para a seção social.
export default function TabsSocial() {
  const { secao, abaSocial, irParaSocial, amizades, grupos, user, naoLidas } = useStore();

  const pendentes = amizades.filter((a) => a.status === "pendente" && a.para === user?.id).length;
  const aceitos = amizades.filter((a) => a.status === "aceita").length;

  const abas = [
    { id: "amigos", label: "Amigos", n: aceitos, Icone: IconPessoas },
    { id: "chat", label: "Conversas", n: aceitos + grupos.length, Icone: IconChatBalao },
    { id: "grupos", label: "Grupos", n: grupos.length, Icone: IconPessoas3 },
    { id: "trilha", label: "Trilha", n: 0, Icone: IconRota },
  ];

  return (
    <div className="tabs-social-row" role="tablist" aria-label="Recursos sociais">
      {abas.map(({ id, label, n, Icone }) => {
        const ativa = secao === "social" && abaSocial === id;
        return (
          <button
            key={id}
            className={`tab tab-social ${ativa ? "active" : ""}`}
            role="tab"
            aria-selected={ativa}
            data-tab={id}
            onClick={() => irParaSocial(id)}
          >
            <Icone /> {label}
            <span className="count">{n}</span>
            {id === "amigos" && pendentes > 0 && <span className="con-badge">{pendentes}</span>}
            {id === "chat" && naoLidas.length > 0 && <span className="con-badge">{naoLidas.length}</span>}
          </button>
        );
      })}
    </div>
  );
}
