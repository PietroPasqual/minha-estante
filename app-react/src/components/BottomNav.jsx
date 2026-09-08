import { motion } from "motion/react";
import { useCampos } from "../store/useCampos";
import { IconLivroFechado, IconPessoas, IconGlobo, IconPerfil } from "./Icons";
import { traduzir } from "../lib/i18n";
import { prefereMenosMovimento } from "../lib/media";

// ---------- Navegação inferior (celular) ----------
// Estante, Em alta, Social e Perfil. Quatro destinos, na mesma ordem do
// rail do PC — há teste prendendo os dois com os mesmos caminhos na
// mesma ordem, porque três navegações para o mesmo app não podem
// discordar sobre onde as coisas ficam.
//
// ---------- "Em alta" subiu para o segundo lugar ----------
// Pedido do dono, e a ordem tem uma lógica: os dois primeiros destinos
// são sobre OBRAS — a sua estante e o que descobrir —, e os dois
// últimos sobre PESSOAS — quem você segue e você. "Em alta" deixou de
// ser uma lista da semana e virou a seção de descoberta inteira (busca
// no catálogo, "Para você", populares), e uma porta desse tamanho não
// fica em terceiro.
//
// "Em alta" não é aba do social porque não é sobre os seus amigos: é
// sobre o app inteiro. Estava lá por um dia, e a fileira do social
// sugeria que o número dela era sobre eles.
//
// O Feed era o primeiro ícone. Foi desligado por segurança — o porquê
// está em uiSlice.js, junto do `secao`.
//
// ---------- o rótulo voltou a aparecer ----------
// Ele era `sr-only`: existia para o leitor de tela e não para o olho. A
// justificativa registrada era que "os rótulos não cabiam lado a lado
// quando eram quatro" — e a conta refeita mostra que cabem. Medido, com
// a fonte de 10px que o CSS pede: num telefone de 320px cada item tem
// 78px úteis, e o rótulo mais largo ("Em alta", 8 caracteres) mede 44px.
// Sobram 34px.
//
// O que se ganha vale o espaço: quatro ícones mudos obrigam a decorar a
// ordem, e o do globo — que é "Em alta" — não tem como ser adivinhado.
// O de livro e o de pessoas até se leem sozinhos; um globo não diz "o
// que está bombando no app inteiro".
//
// ---------- `aria-current`, e não só a classe ----------
// A classe pinta; ela não CONTA. Quem navega por leitor de tela ouvia
// quatro botões idênticos e nenhuma indicação de onde estava. É a mesma
// correção que os botões do cabeçalho já tinham recebido.
export default function BottomNav() {
  const { abrirForm, abrirPerfil, secao, setSecao, amizades, user, naoLidas, idioma } = useCampos(
    "abrirForm",
    "abrirPerfil",
    "secao",
    "setSecao",
    "amizades",
    "user",
    "naoLidas",
    "idioma"
  );
  const pendentes = amizades.filter((a) => a.status === "pendente" && a.para === user?.id).length;
  const t = (texto) => traduzir(idioma, texto);
  const parado = prefereMenosMovimento();

  // ---------- os quatro caminhos vêm de uma lista ----------
  // Eles eram quatro blocos de JSX quase iguais, e "quase" é o problema:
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
    { id: "alta", rotulo: t("Em alta"), ico: <IconGlobo />, ir: () => setSecao("alta") },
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
          </button>
        );
      })}

      {/* O `+` é da ESTANTE: ele cria obra, e obra só existe lá. No
          Perfil e no Social ele não aparece — não é escondido por CSS,
          é não desenhado. */}
      {secao === "lib" && (
        <button className="fab" onClick={() => abrirForm(null)} aria-label={t("Nova obra")}>
          +
        </button>
      )}
    </nav>
  );
}
