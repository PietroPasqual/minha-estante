import { useStore } from "../../../store/useStore";
import * as perfilService from "../../../services/perfilService";
import { podePublicar, TIPOS_PADRAO } from "../../../lib/feed";
import { visibilidadeDe, estanteVisivelDe } from "../../../lib/relacao";
import CabecalhoPainel from "./CabecalhoPainel";
import BloqueadosCard from "../BloqueadosCard";
import EstantePublicaCard from "../EstantePublicaCard";

// Os rótulos dos três valores de `VISIBILIDADES` (lib/relacao.js), na
// mesma ordem — do mais fechado ao mais aberto.
const ROTULOS_VISIBILIDADE = [
  ["privado", "Só eu"],
  ["amigos", "Amigos"],
  ["publico", "Qualquer pessoa"],
];

// Os mesmos três valores de `ESTANTES`, e de propósito com os MESMOS
// rótulos do controle acima: dois vocabulários para a mesma escala
// fariam a pessoa comparar palavras em vez de comparar alcance.
//
// O que muda entre os dois controles é o que está EMBAIXO deles — e
// isso o rótulo do grupo diz, não o do chip.
const ROTULOS_ESTANTE = ROTULOS_VISIBILIDADE;

// Os OITO tipos que o app gera hoje. `conquistou` continua sem o que
// publicar, e mostrar um interruptor para ele seria prometer o que não
// existe.
//
// `resenhou` e `listou` nascem DESLIGADOS como todos os outros fora do
// padrão (TIPOS_PADRAO é só iniciou/finalizou). Escrever uma resenha e
// anunciar que escreveu são duas decisões, e a segunda é opt-in.
// prettier-ignore
const ROTULOS_FEED = [
  ["iniciou",   "Comecei uma obra"],
  ["finalizou", "Terminei uma obra"],
  ["releu",     "Voltei a ler/ver"],
  ["avaliou",   "Dei nota"],
  ["favoritou", "Favoritei"],
  ["adicionou", "Adicionei à estante"],
  ["listou",    "Publiquei uma lista"],
  ["resenhou",  "Escrevi uma resenha"],
];

// ---------- Painel: Privacidade ----------
// Tudo que responde "quem alcança você": quem vê o perfil, quem vê a
// estante, o que vai para o feed, quem está bloqueado e o link público.
// Os três controles gravam NA HORA, sem botão de salvar — ver cada um.
export default function PainelPrivacidade() {
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const setPerfil = useStore((s) => s.setPerfil);
  const mostrarToast = useStore((s) => s.mostrarToast);

  // ---------- o interruptor do feed ----------
  // Grava na hora, sem esperar o "Salvar alterações": é um botão de
  // liga/desliga, e um que só vale depois de outro botão é o tipo de
  // coisa que faz a pessoa achar que publicou o que não publicou.
  const publica = (tipo) => podePublicar(tipo, perfil && perfil.feed_tipos);
  const alternarTipo = async (tipo) => {
    const atual = Array.isArray(perfil && perfil.feed_tipos) ? perfil.feed_tipos : TIPOS_PADRAO;
    const novos = atual.includes(tipo) ? atual.filter((t) => t !== tipo) : [...atual, tipo];
    // A tela vira antes da rede: o toque tem de responder na hora.
    setPerfil({ ...(perfil || { user_id: user.id }), feed_tipos: novos });
    try {
      // `salvarPerfil` faz leitura-e-mescla no servidor e devolve a
      // linha JÁ mesclada — adota ela, e não fica só com o palpite local
      // (perfil + este campo). Sem isto, se outra aba/aparelho tivesse
      // mudado algo (bio, avatar, @nick) depois da última busca completa
      // desta tela, esse interruptor sozinho gravava certo no banco mas
      // a tela ficava presa na foto velha até um recarregamento inteiro.
      setPerfil(await perfilService.salvarPerfil(user.id, { feed_tipos: novos }));
    } catch (e) {
      setPerfil({ ...(perfil || { user_id: user.id }), feed_tipos: atual });
      mostrarToast("Não foi possível salvar a preferência.");
    }
  };

  // ---------- quem pode ver o perfil e o feed ----------
  // Mesmo desenho do interruptor do feed acima: grava na hora, sem
  // esperar "Salvar alterações" — um controle de privacidade que só
  // vale depois de outro botão é exatamente o tipo de coisa que faz
  // alguém achar que já está protegido quando não está.
  //
  // A REGRA mora no banco (supabase/seguidores.sql) — isto aqui só
  // manda o valor. `lib/relacao.js` é o espelho que decide o que a
  // TELA oferece, não o que o servidor aceita.
  const visibilidade = visibilidadeDe(perfil);
  const alternarVisibilidade = async (v) => {
    if (v === visibilidade) return;
    const atual = visibilidade;
    setPerfil({ ...(perfil || { user_id: user.id }), visibilidade: v });
    try {
      // Mesmo motivo do `alternarTipo` acima: adota a linha que o
      // servidor devolve já mesclada, em vez de ficar só com o palpite
      // local.
      setPerfil(await perfilService.salvarPerfil(user.id, { visibilidade: v }));
    } catch (e) {
      setPerfil({ ...(perfil || { user_id: user.id }), visibilidade: atual });
      mostrarToast("Não foi possível salvar a preferência.");
    }
  };

  // ---------- e quem pode ver a ESTANTE ----------
  // Eixo separado do de cima porque são perguntas separadas: "quem me
  // vê" e "quem vê o que eu leio". Ver o cabeçalho do
  // supabase/estante-visivel.sql, que é onde a regra vale de verdade.
  //
  // Grava na hora, pelo mesmo motivo do controle acima: privacidade que
  // só vale depois de outro botão faz alguém achar que já está
  // protegido quando não está.
  const estanteVisivel = estanteVisivelDe(perfil);
  const alternarEstante = async (v) => {
    if (v === estanteVisivel) return;
    const atual = estanteVisivel;
    setPerfil({ ...(perfil || { user_id: user.id }), estante_visivel: v });
    try {
      setPerfil(await perfilService.salvarPerfil(user.id, { estante_visivel: v }));
    } catch (e) {
      setPerfil({ ...(perfil || { user_id: user.id }), estante_visivel: atual });
      mostrarToast("Não foi possível salvar a preferência.");
    }
  };

  return (
    <div className="config-painel">
      <CabecalhoPainel titulo="Privacidade" />

      {/* ---------- quem pode ver o perfil ----------
          "Amigos" continua valendo mesmo aqui embaixo de "Só eu" — a
          amizade aceita sempre vê (ver o comentário em
          podeVerPerfil em lib/relacao.js). O que este controle decide é
          só o degrau ACIMA da amizade: quem SEGUE sem ser amigo. */}
      <div className="field">
        <span className="rotulo-grupo" id="g-visibilidade">
          Quem pode ver seu perfil e feed{" "}
          <span className="label-hint">(amigos sempre veem; isto é para quem só segue)</span>
        </span>
        <div className="chips grade-2" role="group" aria-labelledby="g-visibilidade">
          {ROTULOS_VISIBILIDADE.map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              className={`chip ${visibilidade === v ? "on" : ""}`}
              aria-pressed={visibilidade === v}
              onClick={() => alternarVisibilidade(v)}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      {/* ---------- quem pode ver a estante ----------
          Colado no controle de cima porque a pergunta é vizinha, e
          separado dele porque a resposta é outra. Aqui "Amigos" NÃO é
          o piso: escolher "Só eu" fecha a estante para os amigos
          também, e o banco fecha junto (supabase/estante-visivel.sql).
          É a diferença que o texto do grupo precisa carregar. */}
      <div className="field">
        <span className="rotulo-grupo" id="g-estante">
          Quem pode ver sua estante e suas notas{" "}
          <span className="label-hint">(&quot;Só eu&quot; fecha para os amigos também)</span>
        </span>
        <div className="chips grade-2" role="group" aria-labelledby="g-estante">
          {ROTULOS_ESTANTE.map(([v, rotulo]) => (
            <button
              key={v}
              type="button"
              className={`chip ${estanteVisivel === v ? "on" : ""}`}
              aria-pressed={estanteVisivel === v}
              onClick={() => alternarEstante(v)}
            >
              {rotulo}
            </button>
          ))}
        </div>
        {/* O link `?share=` é a OUTRA porta, com interruptor próprio
            logo abaixo neste mesmo painel. Sem esta frase, "Só eu" seria
            mentira para quem deixou o link ligado. */}
        {estanteVisivel === "privado" && (
          <p className="label-hint" style={{ marginTop: 6 }}>
            O link público da estante é separado disto e continua valendo — desligue-o no cartão
            &quot;Estante pública&quot;, mais abaixo.
          </p>
        )}

        {/* ---------- a consequência que não tem interruptor ----------
            Ser sugerido a estranhos não é uma opção a ligar: é o que
            acontece com os DOIS controles em "Qualquer pessoa". Quem
            escolhe isso tem direito de saber AQUI, e não de descobrir
            aparecendo na tela de alguém.

            É a lição que o supabase/feed-desligado.sql registrou: da
            última vez, gente que nunca escolheu aparecer passou a
            aparecer, e o Feed inteiro teve de ser desligado. Aqui a
            escolha é explícita — e dizer o que ela faz é parte de ser
            explícita. */}
        {visibilidade === "publico" && estanteVisivel === "publico" && (
          <p className="label-hint" style={{ marginTop: 6 }}>
            Com os dois controles em &quot;Qualquer pessoa&quot;, você pode ser sugerido a quem lê
            as mesmas obras que você. Fechar qualquer um dos dois tira você da lista.
          </p>
        )}
      </div>

      <hr className="divider" />

      {/* ---------- o que vai para o feed ----------
          Uma lista do que PUBLICA e não do que bloqueia: quando um tipo
          novo existir, ele simplesmente não estará na lista de ninguém e
          nasce desligado. Ver supabase/feed-preferencias.sql. */}
      <div className="field">
        {/* <span> e não <label>: um rótulo de GRUPO não tem controle
            único para apontar, e o `<label>` sem `htmlFor` não criava
            grupo nenhum — o leitor de tela lia seis botões soltos.
            Mesmo par `rotulo-grupo` + `aria-labelledby` do ObraForm. */}
        <span className="rotulo-grupo" id="g-feed">
          O que seus amigos veem <span className="label-hint">(o resto fica só seu)</span>
        </span>
        <div className="chips grade-2" role="group" aria-labelledby="g-feed">
          {ROTULOS_FEED.map(([id, rotulo]) => {
            const ligado = publica(id);
            return (
              <button
                key={id}
                type="button"
                className={`chip ${ligado ? "on" : ""}`}
                aria-pressed={ligado}
                onClick={() => alternarTipo(id)}
              >
                {rotulo}
              </button>
            );
          })}
        </div>
      </div>

      <hr className="divider" />

      {/* Antes da Estante pública: os dois respondem "quem alcança
          você". Ele some sozinho quando não há ninguém bloqueado, então
          não leva divisor próprio — mesma regra do ListasOrfasCard, no
          painel Seus dados. */}
      <BloqueadosCard />

      <EstantePublicaCard />
    </div>
  );
}
