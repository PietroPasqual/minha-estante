import { useCampos } from "../store/useCampos";
import {
  IconLivroFechado,
  IconPessoas,
  IconPerfil,
  IconChama,
  IconChevronEsq,
  IconChevronDir,
  IconGrafico,
  IconDado,
  IconCaixa,
  IconMarcar,
} from "./Icons";
import { traduzir } from "../lib/i18n";
import { nivelDe } from "../lib/marcos";
import { nomeDeExibicao, inicialDe } from "../lib/helpers";

// ---------- Navegação lateral (PC) ----------
// A coluna fixa à esquerda, acima de 1200px. É a resposta à tese do
// documento de desktop: o app crescia em LARGURA e não em ESTRUTURA —
// uma pilha de celular, só que mais larga, com a navegação rolando para
// fora da tela junto com o resto.
//
// ---------- os mesmos três caminhos, e nenhum a mais ----------
// Estante, Social e Perfil: exatamente os do `BottomNav`, na mesma
// ordem. Não é economia, é o ponto — quem aprendeu a navegar no celular
// não reaprende nada no computador. Idioma e Guia continuam no
// cabeçalho: são configuração, não navegação.
//
// O Feed não está aqui pelo mesmo motivo que não está no BottomNav nem
// no Masthead: foi desligado por segurança (ver uiSlice.js, junto do
// `secao`). Religá-lo é acrescentar um item nos três lugares.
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
    amizades,
    user,
    naoLidas,
    idioma,
    railRecolhido,
    alternarRail,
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
  } = useCampos(
    "secao",
    "setSecao",
    "abrirPerfil",
    "amizades",
    "user",
    "naoLidas",
    "idioma",
    "railRecolhido",
    "alternarRail",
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
    "selecionadas"
  );
  const t = (texto) => traduzir(idioma, texto);
  const nome = nomeDeExibicao(perfil, user);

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
      // ---------- o `title` só quando o rótulo não está à vista ----------
      // Recolhido sobra o ícone, e ícone sozinho é adivinhação para quem
      // usa mouse. O `title` é o que o ponteiro descobre parando em cima.
      //
      // Condicional, e não sempre: com o rótulo visível o balão repetiria
      // a palavra que já está escrita ao lado, a 11px de distância.
      //
      // Isto NÃO substitui o rótulo fora da tela (ver `.rail-recolhido
      // .rail-txt` no CSS): `title` é dica de mouse, não nome acessível
      // confiável — leitor de tela nenhum garante lê-lo. Os dois cobrem
      // gente diferente.
      title={railRecolhido ? rotulo : undefined}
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
    <button
      className="rail-extra"
      onClick={aoTocar}
      // Mesma regra dos caminhos: o balão só quando o rótulo não está à
      // vista, senão ele repete a palavra escrita ao lado.
      title={railRecolhido ? rotulo : undefined}
    >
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
      {/* ---------- recolher não é esconder ----------
          Recolhido, o rail vira uma tira de ícones e devolve 136px ao
          conteúdo — mas continua na tela. Esconder de vez deixaria o PC
          sem caminho nenhum à vista, que é o defeito que este componente
          existe para consertar.

          O rótulo do botão é o que o toque FAZ, não o estado atual — o
          mesmo padrão do seletor de idioma no cabeçalho, que mostra a
          língua para onde vai. `aria-expanded` conta o estado a quem usa
          leitor de tela, que é onde essa informação pertence.

          ---------- e `aria-controls` diz o estado DE QUÊ ----------
          Sozinho, o `aria-expanded` anuncia "recolhido" sem dizer o que
          foi recolhido: a pessoa ouve um estado solto. O `aria-controls`
          amarra o botão à região que ele encolhe, e aí o anúncio passa a
          ser sobre a "Navegação principal". */}
      <button
        className="rail-alternar"
        onClick={alternarRail}
        aria-expanded={!railRecolhido}
        aria-controls="rail-nav"
        aria-label={railRecolhido ? t("Expandir menu") : t("Recolher menu")}
        title={railRecolhido ? t("Expandir menu") : t("Recolher menu")}
      >
        {/* A ponta aponta para onde a tira VAI, não para onde ela está —
            o mesmo critério do `aria-label` logo acima. */}
        <span className="rail-alternar-ico" aria-hidden="true">
          {railRecolhido ? <IconChevronDir /> : <IconChevronEsq />}
        </span>
      </button>
      <div className="rail-itens">
        {item("lib", () => setSecao("lib"), IconLivroFechado, t("Estante"))}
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
        {item("perfil", abrirPerfil, IconPerfil, t("Perfil"))}
      </div>

      {/* ---------- os destinos que o ⋯ escondia ----------
          Abaixo dos caminhos o rail ia vazio até o rodapé — ~500px numa
          janela de 820. O dono viu e pediu para ocupar.

          O que entra aqui não é invenção: Estatísticas, Sortear e
          Arquivo já existem, atrás do "⋯ Mais" da barra da estante. O
          comentário de lá diz por que foram parar num menu — "menos
          usados ficam agrupados para a barra não estourar". É restrição
          de ESPAÇO da barra, e o rail tem espaço sobrando.

          ---------- e por que isto não é a "segunda porta" que recusei ----------
          O rodapé de identidade ficou sem clique porque abrir o Perfil
          por ele seria a segunda porta VISÍVEL para o mesmo lugar, a
          150px da primeira. Aqui é diferente: no ⋯ os três estão
          escondidos atrás de um clique, então não há duas portas à vista
          disputando — há uma gaveta e um atalho.

          ---------- e depois o ⋯ saiu do PC ----------
          Enquanto os dois existiam lado a lado, isto aqui era gaveta e
          atalho. O dono olhou a tela e mandou tirar o botão "Mais" do
          PC: com os destinos à vista na coluna, o menu virava a segunda
          porta que este arquivo já tinha recusado no rodapé.

          Então acima de 1200px estes botões não são mais atalho — são o
          caminho. Abaixo, o menu continua inteiro e é ele o único: o
          rail não existe ali. Quem separa os dois é uma linha só de CSS
          (`.subbar .menu-wrap`, no bloco de 1200px), e o
          rail-no-pc.test.js prende os dois pisos no mesmo número. */}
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

      {/* ---------- o rodapé de identidade ----------
          Abaixo dos três caminhos o rail ia vazio até o fim da tela. Com
          os itens no alto (eles subiram quando o cabeçalho parou de
          atravessar por cima), o vão passou de ~590px numa janela de
          820 — mais espaço vazio do que ocupado.

          O que entra ali é ÂNCORA, não caminho: quem você é nesta conta,
          e a sequência de leitura. `margin-top: auto` no CSS empurra
          para baixo.

          ---------- e por que NÃO é clicável ----------
          O reflexo seria abrir o Perfil no toque, como o chip de
          sequência do cabeçalho faz. Mas o item "Perfil" está a 150px
          daqui, na mesma coluna: seriam duas portas para o mesmo lugar,
          uma em cima da outra, e a de baixo sem rótulo dizendo para onde
          vai. Quem usa leitor de tela ouviria dois controles com o mesmo
          destino e nomes diferentes.

          Então isto é texto. O caminho continua sendo um só. */}
      <div className="rail-rodape">
        <span className="rail-avatar" aria-hidden="true">
          {perfil?.avatar_url ? <img src={perfil.avatar_url} alt="" /> : inicialDe(nome)}
        </span>
        {/* Some junto com os rótulos quando a tira recolhe — sobra o
            avatar, que é o que ainda se reconhece com 64px de largura. */}
        <span className="rail-eu">
          <span className="rail-nome">{nome}</span>
          {streak.atual > 0 && (
            <span
              className="rail-streak"
              // Mesmo `data-nivel` do chip do cabeçalho: o CSS já declara
              // os degraus da escada (10, 25, 50, 100…), e é ele que
              // decide a intensidade da chama. Montar classe com template
              // faria um número fora da escada não casar com nada.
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
      </div>
    </nav>
  );
}
