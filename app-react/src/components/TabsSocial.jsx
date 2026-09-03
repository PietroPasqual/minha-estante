import { useStore } from "../store/useStore";
import { IconPessoas, IconRota, IconGlobo } from "./Icons";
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
    // ---------- por que a terceira aba mora AQUI ----------
    // A BottomNav diz, no próprio comentário dela, que não cabe um
    // quarto ícone. Esta fileira cabe: ela já existe, já é fileira, e
    // "em alta" é social — é sobre o que as outras pessoas estão
    // fazendo.
    //
    // `n: null` porque o número da lista não é uma pendência da pessoa,
    // como os outros dois são (quantos amigos, quantas trilhas). Um
    // "12" ao lado de "Em alta" pareceria aviso.
    //
    // `IconGlobo`, e não `IconChama`: a chama já quer dizer SEQUÊNCIA DE
    // LEITURA neste app (Masthead, StreakBar, RailNav), e um mesmo
    // desenho com dois significados na mesma tela é pior que um desenho
    // sem graça. O globo diz o que a lista é: o app inteiro, e não os
    // seus amigos — que é justamente o que separa esta aba das outras
    // duas.
    { id: "alta", label: "Em alta", n: null, Icone: IconGlobo, avisos: 0 },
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
