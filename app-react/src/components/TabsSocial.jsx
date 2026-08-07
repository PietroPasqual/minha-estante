import { useStore } from "../store/useStore";
import { IconPessoas, IconRota, IconRelogio } from "./Icons";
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
  const { trilhas } = useTrilhas();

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
    // era um zero fixo aqui: a aba mostrava "0" com quatro obras em
    // comum na tela, porque a conta só existia dentro da aba aberta
    { id: "trilha", label: "Trilha", n: trilhas.length, Icone: IconRota, avisos: 0 },
    // Sem contagem, e é o único caso: "12" ao lado de Feed seria o
    // número de eventos da PÁGINA carregada, não de novidades — ele
    // mudaria ao rolar e não significaria nada. As outras duas contam
    // coisas estáveis (quantos amigos, quantas trilhas).
    { id: "feed", label: "Feed", n: null, Icone: IconRelogio, avisos: 0 },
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
