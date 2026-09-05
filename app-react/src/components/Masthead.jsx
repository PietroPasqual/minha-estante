import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { useStore } from "../store/useStore";
import {
  IconBusca,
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

// ---------- a busca só é baixada quando alguém toca na lupa ----------
// Ela vive no cabeçalho, que está em TODA tela do app — e o cabeçalho é
// carregado no pedaço inicial, junto da estante. Trazer a camada, o
// `Vazio` e a conta de tags para dentro dele faria todo mundo pagar por
// uma folha que a maioria abre zero vez por visita.
//
// É a mesma decisão do `HomePage.jsx` com o Social e o Perfil, pelo
// mesmo motivo, e o `Suspense` segura por um instante uma vez só.
const BuscaCamada = lazy(() => import("./BuscaCamada"));

// ---------- Cabeçalho ----------
// Os ids user-badge-label e user-name são usados pelo CSS (herdado do
// app atual) para estilizar o nome — sem eles o texto fica sem cor.
// ---------- o cabeçalho do PC deixa de ser só marca ----------
// A partir de 1200px os quatro destinos saíram daqui e foram para o
// rail — está registrado no `.masthead .logout-btn.desktop-only` do
// `index.css`. O que sobrou era marca, nome e Guia: nada que diga ONDE
// a pessoa está nem O QUE tem na lista.
//
// A faixa presa (ver `--mast-acima`) já carregava a linha do usuário
// para o alto da tela; agora ela carrega contexto de verdade —
// "Estante · 32 obras". É a informação que o `.subbar` da estante dava
// 200px abaixo, e que sumia ao rolar.
//
// `onBuscar` vem do `HomePage`, que é quem tem a paleta (⌘K): sem ela, o
// atalho existe e é invisível. O botão é a porta VISÍVEL para o mesmo
// lugar — no celular a lupa abre a `BuscaCamada`, no PC ela abre a
// paleta, e as duas são a mesma pergunta com a resposta certa para cada
// aparelho.
export default function Masthead({ onBuscar }) {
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

  // ---------- o contexto da seção, e o que sobrou dele ----------
  // Ele nasceu dizendo o NOME da seção aberta ("ESTANTE", "SOCIAL"...) e
  // a contagem ao lado. O nome saiu a pedido do dono, olhando a tela: em
  // toda largura em que esta linha aparece existe uma navegação que já
  // marca o destino aberto, o tempo todo, com a palavra escrita —
  // o rail acima de 1200px, os botões do cabeçalho entre 560 e 1200.
  // Dizer "ESTANTE" a 20px de um item "Estante" grifado é a mesma
  // informação duas vezes, e a segunda é a que ocupa uma linha inteira.
  //
  // A contagem fica: ela é a única metade que a navegação NÃO diz. E é
  // só da estante — é a única seção em que "quantos itens" é uma
  // pergunta com resposta. Ela conta o mesmo conjunto que a lista
  // desenha (sem as arquivadas), senão diria um número que a tela não
  // confirma.
  const quantas = soAtivas(obras).length;

  // ---------- a lupa só existe onde há o que buscar ----------
  // Estado local, e não na loja: nada fora deste cabeçalho precisa saber
  // se a camada está aberta, e pôr na loja faria todo assinante
  // redesenhar a cada abertura. É a mesma escolha que a paleta de
  // comandos já toma no `HomePage.jsx`.
  const [buscaAberta, setBuscaAberta] = useState(false);
  // A busca é da ESTANTE: ela filtra `obras`. Num perfil ou numa
  // conversa a lupa não teria o que fazer, e um botão que muda de seção
  // antes de buscar é um salto, não um atalho.
  const podeBuscar = secao === "lib";

  return (
    <header className="masthead">
      <div className="masthead-inner">
        <h1 className="display">
          Estanty
          <span className="bar" />
        </h1>
        {/* Fica fora da `.user-row` de propósito: ele descreve a TELA, e
            a linha de baixo descreve a PESSOA. Juntos, a contagem era
            lida como mais um selo do usuário.

            Só na estante: sem o nome da seção, nas outras três esta
            linha não teria conteúdo nenhum, e um parágrafo vazio ainda
            ocupa a margem que o CSS lhe dá. */}
        {secao === "lib" && (
          <p className="mast-contexto">
            <span className="mast-contexto-conta mono">
              {quantas === 1 ? "1 obra" : `${quantas} obras`}
            </span>
          </p>
        )}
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
            {/* ---------- a busca do celular ----------
                Só aqui: no PC ela é a ⌘K, que já existe e é melhor. A
                classe `mast-busca` nasce escondida e só aparece dentro
                do bloco de celular do `index.css` — é o mesmo caminho
                do `.mobile-only`, com nome próprio porque este botão é
                `flex` e aquele é `block`. */}
            {podeBuscar && (
              <button
                className="logout-btn mast-busca"
                onClick={() => setBuscaAberta(true)}
                aria-label={t("Buscar")}
              >
                <IconBusca aria-hidden="true" />
              </button>
            )}
            {/* ---------- e a mesma porta no PC ----------
                A paleta responde a ⌘K desde sempre, e ninguém descobre
                um atalho que não está escrito em lugar nenhum. Este
                botão é ela, visível, com a tecla ao lado — que é como
                se ensina um atalho.
                Só existe quando o `HomePage` passa a função, ou seja, só
                em tela larga: é lá que a paleta é montada. */}
            {onBuscar && (
              <button className="logout-btn mast-paleta" onClick={onBuscar}>
                <IconBusca aria-hidden="true" /> {t("Buscar")}
                <kbd className="mast-tecla">⌘K</kbd>
              </button>
            )}
            {/* ---------- o seletor de idioma (🌐 PT/EN) saiu daqui ----------
                Ele oferecia inglês e entregava a NAVEGAÇÃO em inglês com o
                app inteiro em português — o que é pior que não ter
                tradução, porque promete uma coisa e cumpre outra. O motivo
                completo, e a lista do que falta para religar, estão no
                cabeçalho de lib/i18n.js.

                O dicionário, o `traduzir()` e o `IDIOMAS` continuam no
                repositório e continuam sendo chamados por esta barra, pelo
                rail e pelo menu de baixo: religar é devolver este botão. */}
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
            {/* ---------- e "Em alta" precisa estar AQUI também ----------
                Entre 560 e 1200px o rail não existe e a `.bottom-nav`
                não é a barra fixa: estes botões são o único caminho, e
                é a faixa que o `masthead-nav-pc.test.jsx` guarda.

                Sem esta linha a seção nova existia nas outras duas
                navegações e ficava INALCANÇÁVEL no tablet — e um
                `?secao=alta` digitado ali não marcaria caminho nenhum
                como ativo. Entre Social e Perfil, na mesma ordem das
                outras duas: três navegações para o mesmo app não podem
                discordar sobre onde as coisas ficam. */}
            <button
              className={`logout-btn desktop-only ${secao === "alta" ? "ativo" : ""}`}
              aria-current={secao === "alta" ? "page" : undefined}
              onClick={() => setSecao("alta")}
            >
              <IconGlobo /> {t("Em alta")}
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

      {buscaAberta && (
        <Suspense fallback={null}>
          <BuscaCamada onFechar={() => setBuscaAberta(false)} />
        </Suspense>
      )}
    </header>
  );
}
