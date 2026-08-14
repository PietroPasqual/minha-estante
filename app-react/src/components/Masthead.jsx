import { useEffect, useMemo } from "react";
import { useStore } from "../store/useStore";
import {
  IconGuia,
  IconEngrenagem,
  IconChama,
  IconLivroFechado,
  IconPessoas,
  IconGlobo,
} from "./Icons";
import { nivelDe, proximoMarco } from "../lib/marcos";
import { calcularStats } from "../lib/conquistas";
import { tituloEmUso } from "../lib/titulos";
import { soAtivas } from "../lib/arquivo";
import { traduzir } from "../lib/i18n";
import { nomeDeExibicao } from "../lib/helpers";

// ---------- Cabeçalho ----------
// Os ids user-badge-label e user-name são usados pelo CSS (herdado do
// app atual) para estilizar o nome — sem eles o texto fica sem cor.
export default function Masthead() {
  // seletores por campo: o cabeçalho está em toda tela, e assinar a loja
  // inteira o redesenhava a cada toast e a cada capítulo marcado
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const abrirPerfil = useStore((s) => s.abrirPerfil);
  const abrirGuia = useStore((s) => s.abrirGuia);
  const setSecao = useStore((s) => s.setSecao);
  const secao = useStore((s) => s.secao);
  const streak = useStore((s) => s.streak);
  const marcoNovo = useStore((s) => s.marcoNovo);
  const limparMarco = useStore((s) => s.limparMarco);
  const idioma = useStore((s) => s.idioma);
  const trocarIdioma = useStore((s) => s.trocarIdioma);
  const t = (texto) => traduzir(idioma, texto);

  // ---------- a festa dura o tempo da festa ----------
  // O `marcoNovo` é apagado por aqui e não pelo `animationend`: aquele
  // evento não dispara para quem pediu menos movimento no sistema (a
  // animação nem começa), e o selo ficaria marcado como "comemorando"
  // para sempre — com o realce permanente na tela de quem justamente
  // pediu menos.
  //
  // 1400ms é a animação inteira mais uma folga.
  useEffect(() => {
    if (!marcoNovo) return;
    const t = setTimeout(limparMarco, 1400);
    return () => clearTimeout(t);
  }, [marcoNovo, limparMarco]);

  // Era esta mesma expressão escrita à mão. Virou helper porque o rodapé
  // do rail passou a mostrar o nome também, e as duas ficam na mesma
  // tela — uma cópia a mais seria uma chance a mais de divergirem.
  const nome = nomeDeExibicao(perfil, user);

  // ---------- o selo ao lado do nome é escolhido, não fixo ----------
  // Era a palavra "Leitor" escrita à mão. Agora sai das conquistas: a
  // pessoa escolhe no Perfil, e aqui se confere se ela AINDA tem direito
  // ao que escolheu.
  //
  // A conferência acontece no desenho, e não na gravação, porque uma
  // conquista pode voltar a travar — apagar obras derruba "Colecionador".
  // O banco guarda a escolha; o direito é recalculado.
  //
  // `maxSemana` fica de fora: ele custa uma ida ao servidor
  // (`leiturasPorSemana`) e o cabeçalho está em TODA tela. O efeito é
  // que "Velocista" só aparece na lista depois de abrir o Stats — e é
  // melhor um título entrar tarde do que o cabeçalho puxar rede.
  const obras = useStore((s) => s.obras);
  const amizades = useStore((s) => s.amizades);
  const grupos = useStore((s) => s.grupos);
  const titulo = useMemo(() => {
    const stats = calcularStats(soAtivas(obras), {
      amigos: amizades.filter((a) => a.status === "aceita").length,
      grupos: grupos.length,
    });
    return tituloEmUso(perfil?.titulo, stats);
  }, [obras, amizades, grupos, perfil?.titulo]);

  // Comparação frouxa de propósito: o selo é desenhado em maiúsculas
  // pelo CSS, então "leitor" e "Leitor" chegam à tela como a mesma
  // palavra — repetir qualquer uma das duas é igualmente vazio.
  const repeteONome = String(titulo).trim().toLowerCase() === nome.trim().toLowerCase();

  // Mesma contagem do BottomNav, para o atalho de Social do PC também
  // avisar de convite parado — sem ela o convite ficava invisível para
  // quem só usa o cabeçalho.
  const pendentes = amizades.filter((a) => a.status === "pendente" && a.para === user?.id).length;

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <h1 className="display">
          Estanty
          <span className="bar" />
        </h1>
        <div className="user-row">
          <span className="user-badge">
            {/* ---------- o selo some quando só repete o nome ----------
                O nome cai para "Leitor" quando ninguém definiu um, e
                "Leitor" é TAMBÉM o título padrão. O cabeçalho de quem
                acabou de criar conta dizia "LEITOR LEITOR" — os dois
                textos certos, o par sem dizer nada. Só apareceu ao
                desenhar a tela; nenhum teste tinha como pegar, porque
                cada metade está correta sozinha. */}
            {!repeteONome && (
              <span className="user-badge-label" id="user-badge-label">
                {titulo}
              </span>
            )}
            <span id="user-name" className="display">
              {nome}
            </span>
          </span>
          {streak.atual > 0 && (
            <button
              className={`streak-chip-mini ${marcoNovo ? "comemora" : ""}`}
              // O nível é o que o CSS pinta: a chama fica mais intensa a
              // cada degrau da escada (10, 25, 50, 100...). Fica num
              // `data-` e não numa classe montada com template porque
              // assim o CSS declara os degraus que existem, e um número
              // fora da escada simplesmente não casa com regra nenhuma.
              data-nivel={nivelDe(streak.atual)}
              onClick={abrirPerfil}
              title={
                `${streak.atual} dia${streak.atual === 1 ? "" : "s"} seguidos lendo` +
                ` — faltam ${proximoMarco(streak.atual) - streak.atual} para o próximo marco`
              }
            >
              <span className={`chama ${streak.hojeLido ? "aceso" : ""}`} aria-hidden="true">
                <IconChama />
              </span>{" "}
              {streak.atual}
            </button>
          )}
          <span className="spacer" />
          {/* ---------- por que não há mais um "Sair" aqui ----------
              Sair da conta já mora no Perfil, em Configurações ("Sair da
              conta", com a mesma confirmação de fila pendente). Ter os
              dois deixava o cabeçalho do PC com uma porta que o celular
              nunca teve: lá estes botões são `desktop-only` e quem sai,
              sai pelo Perfil — que o BottomNav abre.
              Então o caminho passa a ser UM só, igual nos dois. E o
              cabeçalho perde o botão mais perigoso da tela, que ficava
              a um dedo de distância de "Perfil". */}
          {/* Estes espelham os ícones do BottomNav (que fica escondido no
              PC) — faltavam Estante e Social aqui, e sem eles não havia
              caminho NENHUM de volta para a estante depois de abrir o
              Perfil pelo PC. Eram quatro: o Feed foi desligado por
              segurança (o porquê está em uiSlice.js, junto do `secao`). */}
          <span className="user-actions">
            {/* ---------- mostra a língua ATUAL, não o destino ----------
                Era o contrário, e o motivo estava escrito aqui: o padrão
                da Wikipédia é o rótulo já ser a próxima escolha, o que
                dispensa marcar qual está ativa.

                Trocado a pedido do dono. A objeção do padrão antigo não
                some — "PT" pode ser lido como "clique para pôr em
                português" —, mas ela pesa menos desde que o botão ganhou
                o globo: "🌐 PT" lê como "idioma: PT", que é um rótulo de
                estado, não um convite.

                O que o toque FAZ continua dito por extenso no
                `aria-label` e no `title` ("Switch to English"), e é de lá
                que quem usa leitor de tela tira a ação — o rótulo curto
                nunca foi suficiente para isso. */}
            <button
              className="logout-btn"
              onClick={() => trocarIdioma(idioma === "pt" ? "en" : "pt")}
              aria-label={idioma === "pt" ? "Switch to English" : "Mudar para português"}
              title={idioma === "pt" ? "Switch to English" : "Mudar para português"}
            >
              <IconGlobo /> {idioma === "pt" ? "PT" : "EN"}
            </button>
            <button className="logout-btn" onClick={abrirGuia}>
              <IconGuia /> {t("Guia")}
            </button>
            {/* ---------- qual seção está aberta ----------
                Eram idênticos o tempo todo: nenhum caminho dizia onde a
                pessoa estava. No celular o BottomNav marca o ativo; aqui
                não marcava nada.

                `aria-current="page"` junto com a classe, e não só a
                classe: quem navega por leitor de tela recebe "página
                atual" em vez de depender da cor invertida. */}
            <button
              className={`logout-btn desktop-only ${secao === "lib" ? "ativo" : ""}`}
              aria-current={secao === "lib" ? "page" : undefined}
              onClick={() => setSecao("lib")}
            >
              <IconLivroFechado /> {t("Estante")}
            </button>
            <button
              className={`logout-btn desktop-only ${secao === "social" ? "ativo" : ""}`}
              aria-current={secao === "social" ? "page" : undefined}
              onClick={() => setSecao("social")}
            >
              <IconPessoas /> Social
              {pendentes > 0 && <span className="con-badge">{pendentes}</span>}
            </button>
            <button
              className={`logout-btn desktop-only ${secao === "perfil" ? "ativo" : ""}`}
              aria-current={secao === "perfil" ? "page" : undefined}
              onClick={abrirPerfil}
            >
              <IconEngrenagem /> {t("Perfil")}
            </button>
          </span>
        </div>
      </div>
    </header>
  );
}
