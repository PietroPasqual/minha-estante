import { useCampos } from "../store/useCampos";
import { IconLivroFechado, IconPessoas, IconPerfil } from "./Icons";
import { traduzir } from "../lib/i18n";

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
  } = useCampos(
    "secao",
    "setSecao",
    "abrirPerfil",
    "amizades",
    "user",
    "naoLidas",
    "idioma",
    "railRecolhido",
    "alternarRail"
  );
  const t = (texto) => traduzir(idioma, texto);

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

  return (
    <nav className="rail" aria-label={t("Navegação principal")}>
      {/* ---------- recolher não é esconder ----------
          Recolhido, o rail vira uma tira de ícones e devolve 136px ao
          conteúdo — mas continua na tela. Esconder de vez deixaria o PC
          sem caminho nenhum à vista, que é o defeito que este componente
          existe para consertar.

          O rótulo do botão é o que o toque FAZ, não o estado atual — o
          mesmo padrão do seletor de idioma no cabeçalho, que mostra a
          língua para onde vai. `aria-expanded` conta o estado a quem usa
          leitor de tela, que é onde essa informação pertence. */}
      <button
        className="rail-alternar"
        onClick={alternarRail}
        aria-expanded={!railRecolhido}
        aria-label={railRecolhido ? t("Expandir menu") : t("Recolher menu")}
        title={railRecolhido ? t("Expandir menu") : t("Recolher menu")}
      >
        <span aria-hidden="true">{railRecolhido ? "»" : "«"}</span>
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
    </nav>
  );
}
