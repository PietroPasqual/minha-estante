import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useCampos } from "../store/useCampos";
import {
  IconLivroFechado,
  IconLivroAberto,
  IconPessoas,
  IconPerfil,
  IconChama,
  IconGrafico,
  IconDado,
  IconCaixa,
  IconMarcar,
  IconEngrenagem,
  IconSair,
  IconGlobo,
  IconFeed,
} from "./Icons";
import { traduzir } from "../lib/i18n";
import { nivelDe } from "../lib/marcos";
import { nomeDeExibicao } from "../lib/helpers";
import Avatar from "./Avatar";

// ---------- Navegação lateral (PC) ----------
// A coluna fixa à esquerda, acima de 1200px. É a resposta à tese do
// documento de desktop: o app crescia em LARGURA e não em ESTRUTURA —
// uma pilha de celular, só que mais larga, com a navegação rolando para
// fora da tela junto com o resto.
//
// ---------- os mesmos caminhos do celular, e nenhum a mais ----------
// Estante, For you, Feed, Social e Perfil: exatamente os do `BottomNav`,
// na mesma ordem. Não é economia, é o ponto — quem aprendeu a navegar no
// celular não reaprende nada no computador. Idioma e Guia continuam no
// cabeçalho: são configuração, não navegação.
//
// O Feed voltou aos três lugares (aqui, no `BottomNav` e no `Masthead`)
// no mesmo gesto: ele esteve fora por segurança, e quem fechou o buraco
// foi o supabase/feed-desligado.sql — a política que abria a atividade
// de todo perfil `publico` caiu, e a plateia do feed voltou a ser dono,
// amigos e seguidores.
//
// ---------- por que o CSS esconde, e não um `if` ----------
// Este elemento existe no DOM em QUALQUER largura; quem o segura fora do
// celular é `display: none` na regra base do CSS (ver `.rail` no
// index.css, e o rail-no-pc.test.js que prende isso).
//
// A alternativa seria renderizar por condição, como a vitrine da entrada
// faz. Ela não se justifica aqui: a vitrine monta um `Card` inteiro, que
// assina uma dúzia de campos da loja só para nunca aparecer. O rail
// assina três campos que o `Masthead` — que está em toda tela — já
// assina de qualquer forma. Não há trabalho novo escondido atrás do
// `display: none`.
//
// E há um ganho: com o rail sempre no DOM, o `masthead-nav-pc.test.jsx`
// continua valendo sem uma linha alterada. Ele guarda a faixa de 560 a
// 1200px, onde o `.bottom-nav` já sumiu e o rail ainda não apareceu — e
// é lá que os botões do cabeçalho continuam sendo a navegação inteira.
export default function RailNav() {
  const {
    secao,
    setSecao,
    abrirPerfil,
    setAbaPerfil,
    sairDaConta,
    saindo,
    amizades,
    user,
    naoLidas,
    depoimentosPendentes,
    idioma,
    abrirStats,
    abrirRoleta,
    alternarArquivadas,
    mostrarArquivadas,
    selecionarPrimeira,
    selecionadas,
    // ---------- os dois campos novos, e o que eles custam ----------
    // `perfil` muda quando se troca nome, foto ou preferência — raro.
    // `streak` muda a cada capítulo marcado, que é o gesto mais repetido
    // do app: a tira passa a redesenhar junto.
    //
    // Medido pelo que ela É: três botões e um rodapé, sem lista e sem
    // imagem além do avatar. O `Masthead` já redesenha nas duas mesmas
    // mudanças e carrega muito mais que isso — inclusive um
    // `calcularStats` sobre a estante inteira, que este não tem.
    //
    // O `useCampos` usa `useShallow`, então assinar os dois não traz o
    // resto da loja junto: marcar capítulo não redesenha o rail por
    // causa de `obras`, só por causa do `streak` que aquele gesto mexeu.
    perfil,
    streak,
    abrirFoco,
    sessaoLeitura,
  } = useCampos(
    "secao",
    "setSecao",
    "abrirPerfil",
    "setAbaPerfil",
    "sairDaConta",
    "saindo",
    "amizades",
    "user",
    "naoLidas",
    "depoimentosPendentes",
    "idioma",
    "perfil",
    "streak",
    // Os três secundários, que a barra da estante guardava no "⋯ Mais".
    // Nenhum muda com frequência: `mostrarArquivadas` só ao trocar de
    // vista, e os outros dois são ações.
    "abrirStats",
    "abrirRoleta",
    "alternarArquivadas",
    "mostrarArquivadas",
    // O quarto veio quando o "⋯ Mais" saiu do PC: ele era o único item
    // do menu sem lugar aqui, e sem isto a seleção múltipla ficava sem
    // porta nenhuma alcançável por teclado acima de 1200px.
    "selecionarPrimeira",
    "selecionadas",
    // ---------- e o Modo Foco, que NÃO é da estante ----------
    // Os quatro acima operam sobre a estante e por isso só existem nela.
    // Este é outro caso: a sessão de leitura atravessa o app inteiro (é
    // o que o painel flutuante já faz), então esconder a porta dela no
    // Social ou no Perfil seria esconder o caminho de volta para uma
    // sessão que está correndo naquele instante.
    "abrirFoco",
    "sessaoLeitura"
  );
  const t = (texto) => traduzir(idioma, texto);
  const nome = nomeDeExibicao(perfil, user);

  // ---------- menu compacto da conta ----------
  // O rodapé continua sendo a mesma âncora visual. A única mudança é que
  // suas três partes viram um botão só e abrem um menu leve, sem overlay.
  // O portal impede que o overflow do rail corte a caixa quando a coluna
  // estiver recolhida ou a janela for baixa.
  const [menuContaAberto, setMenuContaAberto] = useState(false);
  const [posicaoMenuConta, setPosicaoMenuConta] = useState(null);
  const botaoConta = useRef(null);
  const menuConta = useRef(null);

  const fecharMenuConta = useCallback((devolverFoco = false) => {
    setMenuContaAberto(false);
    setPosicaoMenuConta(null);
    if (devolverFoco) {
      setTimeout(() => {
        if (botaoConta.current?.isConnected) botaoConta.current.focus();
      }, 0);
    }
  }, []);

  useLayoutEffect(() => {
    if (!menuContaAberto) return undefined;

    const posicionar = () => {
      const botao = botaoConta.current;
      if (!botao) return;
      const margem = 12;
      const distancia = 8;
      const largura = Math.min(220, window.innerWidth - margem * 2);
      const caixa = botao.getBoundingClientRect();
      const alturaMenu = menuConta.current?.offsetHeight || 148;
      const esquerda = Math.min(Math.max(margem, caixa.left), window.innerWidth - largura - margem);
      const cabeAcima = caixa.top - distancia - alturaMenu >= margem;
      const topo = cabeAcima
        ? caixa.top - distancia - alturaMenu
        : Math.min(caixa.bottom + distancia, window.innerHeight - alturaMenu - margem);

      setPosicaoMenuConta({ left: esquerda, top: Math.max(margem, topo), width: largura });
    };

    posicionar();
    window.addEventListener("resize", posicionar);
    window.addEventListener("scroll", posicionar, true);
    return () => {
      window.removeEventListener("resize", posicionar);
      window.removeEventListener("scroll", posicionar, true);
    };
  }, [menuContaAberto]);

  useEffect(() => {
    if (!menuContaAberto) return undefined;

    const focaveis = () => [
      ...(menuConta.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || []),
    ];

    const fora = (evento) => {
      if (
        !botaoConta.current?.contains(evento.target) &&
        !menuConta.current?.contains(evento.target)
      ) {
        fecharMenuConta();
      }
    };

    const noTeclado = (evento) => {
      if (evento.key === "Escape") {
        evento.preventDefault();
        fecharMenuConta(true);
        return;
      }

      const itens = focaveis();
      if (!itens.length) return;
      const atual = itens.indexOf(document.activeElement);

      if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
        evento.preventDefault();
        const passo = evento.key === "ArrowDown" ? 1 : -1;
        itens[(atual + passo + itens.length) % itens.length].focus();
      } else if (evento.key === "Home") {
        evento.preventDefault();
        itens[0].focus();
      } else if (evento.key === "End") {
        evento.preventDefault();
        itens[itens.length - 1].focus();
      } else if (evento.key === "Tab") {
        evento.preventDefault();
        const passo = evento.shiftKey ? -1 : 1;
        itens[(atual + passo + itens.length) % itens.length].focus();
      }
    };

    document.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", noTeclado);
    focaveis()[0]?.focus();
    return () => {
      document.removeEventListener("pointerdown", fora);
      window.removeEventListener("keydown", noTeclado);
    };
  }, [menuContaAberto, fecharMenuConta]);

  // Se outra porta mudar de seção enquanto o menu estiver aberto, ele não
  // fica solto sobre a tela nova.
  useEffect(() => {
    setMenuContaAberto(false);
    setPosicaoMenuConta(null);
  }, [secao]);

  const irParaPerfil = () => {
    fecharMenuConta();
    abrirPerfil();
  };

  const irParaConfiguracoes = () => {
    fecharMenuConta();
    abrirPerfil();
    setAbaPerfil("config");
  };

  // Mesma contagem do BottomNav e do Masthead: convite parado precisa
  // aparecer em toda porta que leva ao Social, senão ele fica invisível
  // para quem usa só uma delas.
  const pendentes = amizades.filter((a) => a.status === "pendente" && a.para === user?.id).length;

  // `aria-current="page"` junto com a classe, e não só a classe: quem
  // navega por leitor de tela recebe "página atual" em vez de depender
  // da inversão de cor. É o mesmo par que o cabeçalho já usa.
  const item = (chave, aoTocar, Icone, rotulo, extra = null) => (
    <button
      className={`rail-item ${secao === chave ? "ativo" : ""}`}
      aria-current={secao === chave ? "page" : undefined}
      data-nav={chave}
      onClick={aoTocar}
    >
      <span className="rail-ico" aria-hidden="true">
        <Icone />
      </span>
      <span className="rail-txt">{rotulo}</span>
      {extra}
    </button>
  );

  // Os secundários não têm estado "ativo" — nenhum deles é uma seção. Por
  // isso `extra` é um helper à parte, e não o `item` com um argumento a
  // mais: metade do que o `item` faz (`aria-current`, a classe `ativo`, o
  // `data-nav`) não teria sentido aqui.
  const extra = (aoTocar, Icone, rotulo) => (
    <button className="rail-extra" onClick={aoTocar}>
      <span className="rail-ico" aria-hidden="true">
        <Icone />
      </span>
      <span className="rail-txt">{rotulo}</span>
    </button>
  );

  return (
    // O `id` existe para o `aria-controls` do botão logo abaixo poder
    // apontar para cá. Fixo, e não gerado: há um rail só na tela, e um id
    // instável quebraria a ligação a cada redesenho.
    //
    // O `aria-label` continua sendo o nome anunciado da região — o `id`
    // não concorre com ele.
    <nav id="rail-nav" className="rail" aria-label={t("Navegação principal")}>
      {/* ---------- não há mais botão de recolher ----------
          O rail tinha um botão que o encolhia para uma tira de 64px, só
          ícones, com o rótulo de cada item fora da tela e um `title`
          entrando no lugar dele. O dono mandou tirar, olhando a tela:
          "somente deixar normal".

          O estado morreu junto — não bastava esconder o botão. Ele era
          gravado em `localStorage` (`estante:rail-recolhido`), então
          quem tivesse recolhido uma vez ficaria preso na tira de ícones
          para sempre, sem porta nenhuma para voltar. Sumiram o campo da
          loja, a ação, a classe no `#app-view` e as regras de CSS que
          dependiam dela.

          Com o rótulo sempre à vista, o `title` de cada item saiu
          também: ele existia para o caso de o ícone estar sozinho, e
          repetir a palavra escrita a 11px de distância é balão sem
          função. */}
      <div className="rail-itens">
        {item("lib", () => setSecao("lib"), IconLivroFechado, t("Estante"))}
        {/* Em segundo, na mesma ordem da BottomNav: duas navegações para
            o mesmo app não podem discordar sobre onde as coisas ficam.
            O porquê do segundo lugar está no cabeçalho de lá. */}
        {item("alta", () => setSecao("alta"), IconGlobo, t("For you"))}
        {item("feed", () => setSecao("feed"), IconFeed, t("Feed"))}
        {item(
          "social",
          () => setSecao("social"),
          IconPessoas,
          "Social",
          <>
            {pendentes > 0 && <span className="con-badge">{pendentes}</span>}
            {naoLidas.length > 0 && (
              <span className="rail-ponto" aria-label={t("Mensagens não lidas")} />
            )}
          </>
        )}
        {item(
          "perfil",
          abrirPerfil,
          IconPerfil,
          t("Perfil"),
          depoimentosPendentes > 0 && (
            <span className="rail-ponto" aria-label="Depoimento esperando sua aprovação" />
          )
        )}
      </div>

      {/* ---------- os destinos que o ⋯ escondia ----------
          Abaixo dos caminhos o rail ia vazio até o rodapé — ~500px numa
          janela de 820. O dono viu e pediu para ocupar.

          O que entra aqui não é invenção: Estatísticas, Sortear e
          Arquivo já existem, atrás do "⋯ Mais" da barra da estante. O
          comentário de lá diz por que foram parar num menu — "menos
          usados ficam agrupados para a barra não estourar". É restrição
          de ESPAÇO da barra, e o rail tem espaço sobrando.

          ---------- o rodapé ganhou outra responsabilidade ----------
          Ele começou como identidade sem clique. Agora abre a conta:
          Perfil é só uma das três ações, ao lado de Configurações e Sair,
          e a área inteira tem um único nome acessível. Os atalhos abaixo
          continuam sendo outra pergunta: ações da estante, não da conta.

          ---------- e depois o ⋯ saiu do PC ----------
          Enquanto os dois existiam lado a lado, isto aqui era gaveta e
          atalho. O dono olhou a tela e mandou tirar o botão "Mais" do
          PC: com os destinos à vista na coluna, o menu virava a segunda
          porta que este arquivo já tinha recusado no rodapé.

          Então acima de 1200px estes botões não são mais atalho — são o
          caminho. Abaixo, o menu continua inteiro e é ele o único: o
          rail não existe ali. Quem separa os dois é uma linha só de CSS
          (`.subbar .menu-wrap`, no bloco de 1200px), e o
          rail-no-pc.test.js prende os dois pisos no mesmo número.

          ---------- e por que eles só existem na estante ----------
          Os quatro operam sobre a ESTANTE: as estatísticas são das
          obras, o sorteio tira uma obra da fila, o arquivo é uma vista
          da estante e a seleção marca cards que só a estante desenha.
          Em Feed, Social, For you e Perfil eles ficavam ali, acesos, sem nada
          para fazer — tocar em "Selecionar" no Perfil trocava de seção
          por baixo do dedo, que é o pior jeito de um botão responder.

          Montagem condicional, e não `display: none`: um botão escondido
          por CSS continua no DOM, continua alcançável por Tab e continua
          sendo lido em voz alta. Aqui não há nada para esconder — fora
          da estante estes botões simplesmente não existem. */}
      {/* ---------- a porta do foco, em toda seção ----------
          Ela fica ACIMA dos atalhos da estante, colada neles — o dono
          pediu "no PC perto do arquivo e aqueles outros" —, mas num
          contêiner próprio, porque a regra dela é outra: os de baixo só
          existem na estante, e este existe sempre. Uma classe própria
          (`rail-foco`, em `rail-sessao`) mantém a promessa que o teste
          do rail cobra: o que é atalho DA ESTANTE (`.rail-extra`, dentro
          de `.rail-extras`) não aparece fora dela. O estilo é o mesmo —
          quem junta os dois é uma lista de seletores no CSS, não uma
          classe compartilhada aqui. */}
      <div className="rail-sessao">
        <button className={`rail-foco ${sessaoLeitura ? "ativo" : ""}`} onClick={abrirFoco}>
          <span className="rail-ico" aria-hidden="true">
            <IconLivroAberto />
          </span>
          <span className="rail-txt">{sessaoLeitura ? t("Voltar ao foco") : t("Modo Foco")}</span>
        </button>
      </div>

      {secao === "lib" && (
        <div className="rail-extras">
          {extra(abrirStats, IconGrafico, t("Estatísticas"))}
          {/* "Sortear", e não "Sortear o que ler" como no menu: na tira de
            200px a frase inteira quebra em duas linhas e desalinha das
            vizinhas, que cabem numa. O dado ao lado já diz o resto. */}
          {extra(abrirRoleta, IconDado, t("Sortear"))}
          {extra(
            alternarArquivadas,
            IconCaixa,
            mostrarArquivadas ? t("Sair do arquivo") : t("Ver arquivadas")
          )}
          {/* ---------- o quarto, que não é atalho: é a única porta ----------
            Os três acima são atalho — abaixo de 1200px o "⋯ Mais" da
            barra continua tendo todos. Este é diferente: o menu inteiro
            some no PC, e a seleção múltipla não tem outra entrada
            alcançável por TECLADO. Segurar um card funciona com o
            ponteiro, e é só isso; o Card.jsx aponta para cá em nome
            disso, no comentário que desliga a regra de a11y dele.

            Sem o "ou segure um card" do menu: aqui o gesto não é o
            caminho, o botão é. A dica continua no verbete do guia e na
            fileira de dicas, que é onde ela alcança quem está no
            celular. */}
          {extra(
            selecionarPrimeira,
            IconMarcar,
            selecionadas.length ? t("Sair da seleção") : t("Selecionar")
          )}
        </div>
      )}

      {/* ---------- o rodapé de identidade ----------
          Abaixo dos três caminhos o rail ia vazio até o fim da tela. Com
          os itens no alto (eles subiram quando o cabeçalho parou de
          atravessar por cima), o vão passou de ~590px numa janela de
          820 — mais espaço vazio do que ocupado.

          O que entra ali é ÂNCORA, não caminho: quem você é nesta conta,
          e a sequência de leitura. `margin-top: auto` no CSS empurra
          para baixo.

          ---------- agora é a porta da conta ----------
          Foto, nome e sequência continuam formando a mesma âncora visual,
          mas a área inteira vira um único botão com nome acessível. Ela
          não repete o item Perfil: abre um menu de conta que também reúne
          Configurações e a saída segura. */}
      <button
        ref={botaoConta}
        type="button"
        className={`rail-rodape rail-conta-botao ${menuContaAberto ? "conta-aberta" : ""}`}
        onClick={() => setMenuContaAberto((aberto) => !aberto)}
        aria-label="Abrir opções da conta"
        aria-haspopup="menu"
        aria-expanded={menuContaAberto}
        aria-controls="menu-conta"
      >
        <Avatar classe="rail-avatar" url={perfil?.avatar_url} nome={nome} />
        <span className="rail-eu">
          <span className="rail-nome">{nome}</span>
          {streak.atual > 0 && (
            <span
              className="rail-streak com-chama"
              data-nivel={nivelDe(streak.atual)}
              title={`${streak.atual} dia${streak.atual === 1 ? "" : "s"} seguidos lendo`}
            >
              <span className={`chama ${streak.hojeLido ? "aceso" : ""}`} aria-hidden="true">
                <IconChama />
              </span>{" "}
              {streak.atual}
            </span>
          )}
        </span>
      </button>

      {menuContaAberto &&
        createPortal(
          <div
            id="menu-conta"
            ref={menuConta}
            className="rail-conta-menu"
            role="menu"
            aria-label="Conta"
            style={{
              ...(posicaoMenuConta || { left: 12, top: 12, width: 220 }),
              visibility: posicaoMenuConta ? "visible" : "hidden",
            }}
          >
            <button type="button" role="menuitem" onClick={irParaPerfil}>
              <IconPerfil /> Ver perfil
            </button>
            <button type="button" role="menuitem" onClick={irParaConfiguracoes}>
              <IconEngrenagem /> Configurações
            </button>
            <button
              type="button"
              role="menuitem"
              className="sair"
              onClick={sairDaConta}
              disabled={saindo}
            >
              <IconSair /> {saindo ? "Saindo…" : "Sair da conta"}
            </button>
          </div>,
          document.body
        )}
    </nav>
  );
}
