import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { useCampos } from "../store/useCampos";
import { IconLivroFechado, IconPessoas, IconGlobo, IconFeed, IconPerfil } from "./Icons";
import { traduzir } from "../lib/i18n";
import { prefereMenosMovimento } from "../lib/media";

// ---------- Navegação inferior (celular) ----------
// Estante, For you, Feed, Social e Perfil. Cinco destinos, na mesma
// ordem do rail do PC — há teste prendendo os dois com os mesmos
// caminhos na mesma ordem, porque três navegações para o mesmo app não
// podem discordar sobre onde as coisas ficam.
//
// ---------- "For you" em segundo, e o Feed em terceiro ----------
// A ordem tem uma lógica: os dois primeiros destinos são sobre OBRAS —
// a sua estante e o que descobrir —, e os três últimos sobre PESSOAS —
// o que seus amigos leram, quem você segue e você. "For you" deixou de
// ser uma lista da semana e virou a seção de descoberta inteira (busca
// no catálogo, recomendações, populares), e uma porta desse tamanho não
// fica em terceiro.
//
// O nome era "Em alta"; virou "For you" a pedido do dono. Só o RÓTULO
// mudou — o id da seção continua "alta", porque ele é endereço e não
// redação (ver `SECOES` no lib/rota.js).
//
// Nenhum dos dois é aba do social: "For you" é sobre o app inteiro, e o
// Feed é uma linha do tempo, não uma lista de gente. "Em alta" esteve na
// fileira do social por um dia, e ela sugeria que o número era sobre os
// seus amigos.
//
// ---------- o Feed voltou ----------
// Ele era o primeiro ícone, e saiu por segurança: a atividade de todo
// perfil `publico` era legível por qualquer pessoa logada. Quem fechou
// isso foi o supabase/feed-desligado.sql, no BANCO — e por isso a porta
// pode voltar. O que ele mostra agora é só leitura: ver `TIPOS_DO_FEED`
// no lib/feed.js.
//
// ---------- o rótulo aparece, e com cinco ele ainda cabe ----------
// Ele já foi `sr-only`, com a justificativa de que "os rótulos não
// cabiam lado a lado quando eram quatro". A conta refeita mostrou que
// cabiam; com CINCO ela foi MEDIDA, no Chromium, sobre o build de
// verdade, e não estimada:
//
//   320px  item de 61px; "Estante" e "For you" pedem 38px cada
//   360px  item de 69px; os mesmos 38px
//   412px  item de 79px
//
// Em nenhuma das três a barra transborda nem a página rola de lado (a
// medição confere `scrollWidth > clientWidth` no `.bottom-nav` e no
// documento). Sobram 23px por item no pior caso — apertado, e ainda
// assim folga. Importa medir e não estimar porque o `.bnav-txt` é
// `white-space: nowrap`: o que não cabe não quebra, transborda.
//
// O que se ganha vale o espaço: cinco ícones mudos obrigam a decorar a
// ordem, e o do globo — que é "For you" — não tem como ser adivinhado.
// O de livro e o de pessoas até se leem sozinhos; um globo não diz "o
// que está bombando no app inteiro".
//
// ---------- `aria-current`, e não só a classe ----------
// A classe pinta; ela não CONTA. Quem navega por leitor de tela ouvia
// quatro botões idênticos e nenhuma indicação de onde estava. É a mesma
// correção que os botões do cabeçalho já tinham recebido.
export default function BottomNav() {
  const {
    abrirForm,
    abrirPerfil,
    secao,
    setSecao,
    amizades,
    user,
    naoLidas,
    idioma,
    depoimentosPendentes,
  } = useCampos(
    "abrirForm",
    "abrirPerfil",
    "secao",
    "setSecao",
    "amizades",
    "user",
    "naoLidas",
    "depoimentosPendentes",
    "idioma"
  );
  const pendentes = amizades.filter((a) => a.status === "pendente" && a.para === user?.id).length;
  const t = (texto) => traduzir(idioma, texto);
  const parado = prefereMenosMovimento();

  // ---------- o "+" sai do caminho quando a lista rola para baixo ----------
  // Parado no canto, ele cobria a estrela e o menu da obra que passava
  // por baixo. Rolando para baixo ele se esconde; rolando para cima, ou
  // no topo, volta. Os 8px de folga evitam piscar com o tremor do dedo.
  const [fabEscondido, setFabEscondido] = useState(false);
  useEffect(() => {
    let ultimo = window.scrollY;
    const aoRolar = () => {
      const y = window.scrollY;
      if (y < 80) setFabEscondido(false);
      else if (y > ultimo + 8) setFabEscondido(true);
      else if (y < ultimo - 8) setFabEscondido(false);
      if (Math.abs(y - ultimo) > 8) ultimo = y;
    };
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => window.removeEventListener("scroll", aoRolar);
  }, []);

  // ---------- os cinco caminhos vêm de uma lista ----------
  // Eles eram blocos de JSX quase iguais, e "quase" é o problema:
  // a marca de ativo, o `aria-current` e o alvo de toque precisam ser
  // idênticos nos quatro, e quatro cópias divergem. Os avisos (convite
  // parado, mensagem não lida) continuam sendo do Social e só dele, por
  // isso vêm por função em vez de estarem na lista.
  const destinos = [
    { id: "lib", rotulo: t("Estante"), ico: <IconLivroFechado />, ir: () => setSecao("lib") },
    // `IconGlobo`, e não uma chama: a chama já quer dizer SEQUÊNCIA DE
    // LEITURA neste app (Masthead, StreakBar, RailNav), e um mesmo
    // desenho com dois significados é pior que um sem graça. O globo diz
    // o que a lista é — o app inteiro.
    { id: "alta", rotulo: t("For you"), ico: <IconGlobo />, ir: () => setSecao("alta") },
    { id: "feed", rotulo: t("Feed"), ico: <IconFeed />, ir: () => setSecao("feed") },
    { id: "social", rotulo: "Social", ico: <IconPessoas />, ir: () => setSecao("social") },
    { id: "perfil", rotulo: t("Perfil"), ico: <IconPerfil />, ir: abrirPerfil },
  ];

  return (
    <nav className="bottom-nav" aria-label={t("Navegação principal")}>
      {destinos.map((d) => {
        const ativo = secao === d.id;
        return (
          <button
            key={d.id}
            className={`bnav-item ${ativo ? "ativo" : ""}`}
            data-nav={d.id}
            aria-current={ativo ? "page" : undefined}
            onClick={d.ir}
          >
            {/* ---------- a marca DESLIZA, e é um elemento só ----------
                Era um `::before` no item ativo: trocar de seção apagava
                um risco e acendia outro, em um quadro. Com `layoutId` o
                Motion mede as duas posições e faz o caminho entre elas —
                que é o que diz "você saiu dali e chegou aqui".

                Quem pediu menos movimento recebe a marca direto na
                posição nova: o estado continua mudando e continua
                visível (a tinta cheia do `.ativo` não depende de
                animação nenhuma), o que some é o caminho. */}
            {ativo && (
              <motion.span
                className="bnav-marca"
                layoutId="bnav-marca"
                aria-hidden="true"
                transition={
                  parado ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 42 }
                }
              />
            )}
            <span className="bnav-ico">{d.ico}</span>
            <span className="bnav-txt">{d.rotulo}</span>
            {d.id === "social" && pendentes > 0 && <span className="con-badge">{pendentes}</span>}
            {d.id === "social" && naoLidas.length > 0 && (
              <span className="bnav-dot" aria-label={t("Mensagens não lidas")} />
            )}
            {d.id === "perfil" && depoimentosPendentes > 0 && (
              <span className="bnav-dot" aria-label="Depoimento esperando sua aprovação" />
            )}
          </button>
        );
      })}

      {/* O `+` é da ESTANTE: ele cria obra, e obra só existe lá. No
          Perfil e no Social ele não aparece — não é escondido por CSS,
          é não desenhado. */}
      {secao === "lib" && (
        <button
          className={`fab${fabEscondido ? " escondido" : ""}`}
          onClick={() => abrirForm(null)}
          aria-label={t("Nova obra")}
          inert={fabEscondido ? "" : undefined}
        >
          +
        </button>
      )}
    </nav>
  );
}
