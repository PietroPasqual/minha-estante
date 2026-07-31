import { useStore } from "../store/useStore";
import { IconPessoas, IconPessoas3, IconRota } from "./Icons";

// ---------- Abas sociais ----------
// Ficam sempre visíveis (inclusive no PC, onde não existe barra
// inferior). Clicar em uma delas troca para a seção social.
export default function TabsSocial() {
  const secao = useStore((s) => s.secao);
  const abaSocial = useStore((s) => s.abaSocial);
  const irParaSocial = useStore((s) => s.irParaSocial);
  const amizades = useStore((s) => s.amizades);
  const grupos = useStore((s) => s.grupos);
  const user = useStore((s) => s.user);
  const naoLidas = useStore((s) => s.naoLidas);

  const pendentes = amizades.filter((a) => a.status === "pendente" && a.para === user?.id).length;
  const aceitos = amizades.filter((a) => a.status === "aceita").length;

  // "Amigos" e "Conversas" eram duas abas com a mesma lista de gente:
  // agora são uma só, onde a lista da esquerda abre a conversa e o resto
  // (convites, @nick) fica ao lado. O aviso soma convites e mensagens
  // novas — as duas coisas pedem a mesma atenção.
  const abas = [
    { id: "amigos", label: "Amigos", n: aceitos, Icone: IconPessoas, avisos: pendentes + naoLidas.length },
    { id: "grupos", label: "Grupos", n: grupos.length, Icone: IconPessoas3, avisos: 0 },
    { id: "trilha", label: "Trilha", n: 0, Icone: IconRota, avisos: 0 },
  ];

  return (
    <div className="tabs-social-row" role="tablist" aria-label="Recursos sociais">
      {abas.map(({ id, label, n, Icone, avisos }) => {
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
            {avisos > 0 && (
              <span className="con-badge" aria-label={`${avisos} entre convites e mensagens novas`}>{avisos}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
