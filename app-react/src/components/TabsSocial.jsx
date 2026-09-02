import { useStore } from "../store/useStore";
import { IconPessoas, IconRota } from "./Icons";
import { useTrilhas } from "../hooks/useTrilhas";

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
  const { trilhas, carregando: carregandoTrilhas } = useTrilhas();

  const pendentes = amizades.filter((a) => a.status === "pendente" && a.para === user?.id).length;
  const aceitos = amizades.filter((a) => a.status === "aceita").length;

  // Amigos, Conversas e Grupos eram três abas para a mesma lista de
  // gente. Sobrou uma: a lista da esquerda tem amigos E grupos, abre a
  // conversa de qualquer um, e o resto (convites, @nick, novo grupo)
  // fica ao lado. O aviso soma convites e mensagens novas — as duas
  // coisas pedem a mesma atenção.
  const abas = [
    {
      id: "amigos",
      label: "Amigos",
      n: aceitos + grupos.length,
      Icone: IconPessoas,
      avisos: pendentes + naoLidas.length,
    },
    // A estante completa agora é sob demanda. Antes da primeira abertura,
    // não existe contagem para mostrar — "0" afirmaria que a busca já foi
    // feita e não achou nada.
    {
      id: "trilha",
      label: "Trilha",
      n: carregandoTrilhas ? null : trilhas.length,
      Icone: IconRota,
      avisos: 0,
    },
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
            {n !== null && <span className="count">{n}</span>}
            {avisos > 0 && (
              <span className="con-badge" aria-label={`${avisos} entre convites e mensagens novas`}>
                {avisos}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
