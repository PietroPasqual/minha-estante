import { useStore } from "../store/useStore";
import { IconPessoas, IconRota, IconTrofeu } from "./Icons";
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
    // O ranking era um modal aberto por um botão em cima da Trilha; virou
    // aba ao lado dela (30/09). Sem contagem: o número que caberia aqui é
    // a sua posição, e ela depende do recorte escolhido lá dentro.
    { id: "ranking", label: "Ranking", n: null, Icone: IconTrofeu, avisos: 0 },
    // ---------- "Em alta" NÃO mora mais aqui ----------
    // Ela foi a terceira aba por um dia. Saiu porque as duas de cima são
    // sobre os SEUS amigos (quantos você tem, o que vocês leem juntos) e
    // ela é sobre o app inteiro — pôr as três na mesma fileira sugeria
    // que o número dela também era sobre eles.
    //
    // Virou seção, ao lado de Estante, Social e Perfil. O quarto ícone
    // cabe na BottomNav porque os rótulos já são `sr-only` desde que
    // eram quatro; o comentário de lá conta a história.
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
