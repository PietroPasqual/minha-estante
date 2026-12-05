import { useState } from "react";
import { useStore } from "../../../store/useStore";
import * as perfilService from "../../../services/perfilService";
import { ColunaPublicaAusente } from "../../../services/estanteService";
import Modal from "../../../components/Modal";
import { podePublicar, TIPOS_PADRAO } from "../../../lib/feed";
import { visibilidadeDe, estanteVisivelDe } from "../../../lib/relacao";
import CabecalhoPainel from "./CabecalhoPainel";
import BloqueadosCard from "../BloqueadosCard";
import EstantePublicaCard from "../EstantePublicaCard";
import { enderecoDoPerfil } from "../../../lib/perfilPorEndereco";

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

// Só os tipos que ainda são GRAVADOS (TIPOS_GRAVADOS em lib/feed.js).
// `favoritou`, `listou` e `resenhou` tinham interruptor aqui e saíram
// com a regra "o feed é só leitura": nenhum deles vira linha mais, e um
// interruptor que não liga nada é pior do que interruptor nenhum.
//
// Os dois grupos respondem a perguntas diferentes, e por isso não se
// misturam: o primeiro é o que aparece no feed dos amigos; o segundo não
// aparece em feed nenhum — só conta, somado com o de outras pessoas,
// para montar o For you.
// prettier-ignore
const ROTULOS_FEED = [
  ["iniciou",   "Comecei uma obra"],
  ["finalizou", "Terminei uma obra"],
  ["releu",     "Voltei a ler/ver"],
];
// prettier-ignore
const ROTULOS_FOR_YOU = [
  ["avaliou",   "Dei nota"],
  ["adicionou", "Adicionei à estante"],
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
  const marcarTodas = useStore((s) => s.marcarTodasAsNotas);
  const obras = useStore((s) => s.obras);
  const [confirmandoLote, setConfirmandoLote] = useState(false);
  const [emLote, setEmLote] = useState(false);

  // Quantas anotações a ação alcança, para a confirmação poder dizer um
  // número em vez de "todas". Conta as que têm TEXTO: obra sem anotação
  // não tem linha no banco para mudar.
  const comAnotacao = (obras || []).filter((o) => (o.notes || "").trim()).length;
  const aPublicar = (obras || []).filter((o) => (o.notes || "").trim() && !o.notes_publica).length;

  // ---------- o `finally` não é decoração ----------
  // Sem ele, um erro deixaria os dois botões desabilitados para sempre e
  // a pessoa sem saída a não ser recarregar a tela.
  const aplicarLote = async (publica) => {
    setConfirmandoLote(false);
    setEmLote(true);
    try {
      await marcarTodas(publica);
    } catch (e) {
      // O banco sem o SQL rodado tem uma saída, e ela cabe num toast:
      // dizer só "não deu" mandaria a pessoa procurar defeito na tela.
      mostrarToast(
        e instanceof ColunaPublicaAusente
          ? "Este app ainda não sabe publicar anotação. Falta rodar o notas-no-perfil.sql."
          : "Não deu para mudar as anotações agora."
      );
    } finally {
      setEmLote(false);
    }
  };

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

  // ---------- o interruptor do nível (Etapa 7) ----------
  // Mesmo desenho do interruptor do feed acima: grava na hora, tela
  // primeiro, e devolve ao valor antigo se a rede recusar.
  //
  // ---------- e o que ele NÃO é ----------
  // Ele não é segredo, e o texto na tela diz isso. O nível é uma soma
  // dos mesmos totais que a `estatisticas_publicas` já entrega a quem
  // pode ver a estante — quem quisesse o número conseguiria fazer a
  // conta. O que este botão faz é tirar o número da TELA, e prometer
  // mais do que isso seria mentir num painel de privacidade.
  const mostraNivel = !perfil || perfil.mostrar_nivel !== false;
  const alternarNivel = async () => {
    const novo = !mostraNivel;
    setPerfil({ ...(perfil || { user_id: user.id }), mostrar_nivel: novo });
    try {
      setPerfil(await perfilService.salvarPerfil(user.id, { mostrar_nivel: novo }));
    } catch (e) {
      setPerfil({ ...(perfil || { user_id: user.id }), mostrar_nivel: mostraNivel });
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
  // O endereço curto, sem o `https://`: é como a pessoa o digitaria.
  const linkCurto = (enderecoDoPerfil(perfil?.username) || "").replace(/^https?:\/\//, "");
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
        {/* ---------- o que "Qualquer pessoa" alcança ----------
            Inclui quem NÃO tem conta: estanty.com.br/<nick> abre o perfil
            sem login (supabase/perfil-sem-login.sql). Quem escolhe isso
            tem direito de saber aqui — a mesma lição da frase das
            sugestões, mais abaixo. A estante segue o controle dela. */}
        {visibilidade === "publico" && (
          <p className="label-hint" style={{ marginTop: 6 }}>
            Com &quot;Qualquer pessoa&quot;, seu perfil abre também para quem não tem conta
            {linkCurto ? (
              <>
                , em <strong>{linkCurto}</strong>
              </>
            ) : null}
            {estanteVisivel === "publico"
              ? " — com a estante junto."
              : ". A estante não: ela segue o controle de baixo."}
          </p>
        )}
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

      <div className="field">
        <span className="rotulo-grupo" id="g-for-you">
          O que conta para o For you{" "}
          <span className="label-hint">(não aparece no feed; entra só na contagem)</span>
        </span>
        <div className="chips grade-2" role="group" aria-labelledby="g-for-you">
          {ROTULOS_FOR_YOU.map(([id, rotulo]) => {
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
        <p className="label-hint" style={{ marginTop: 6 }}>
          Entra só somado com o de outras pessoas, para decidir quais obras sobem no For you.
        </p>
      </div>

      <hr className="divider" />

      {/* ---------- o nível do leitor ----------
          Um interruptor só, e não um grupo: a pergunta é de sim ou não.
          Fica depois do feed porque também é "o que os outros veem", e
          antes das anotações, que são sobre texto e não sobre número. */}
      <div className="field">
        <span className="rotulo-grupo" id="g-nivel">
          Seu nível de leitor
        </span>
        <div className="chips" role="group" aria-labelledby="g-nivel">
          <button
            type="button"
            className={`chip ${mostraNivel ? "on" : ""}`}
            aria-pressed={mostraNivel}
            onClick={alternarNivel}
          >
            Mostrar nível
          </button>
        </div>
        {/* Dizer o alcance real do botão, e não só o que ele liga. Um
            painel de privacidade que promete segredo onde só há
            discrição é pior que um que não oferece nada. */}
        <p className="label-hint" style={{ marginTop: 6 }}>
          Desligado, o número some do seu perfil. Quem já pode ver sua estante continua conseguindo
          somar o quanto você leu — isto tira o número da tela, não do alcance.
        </p>
      </div>

      <hr className="divider" />

      {/* ---------- as anotações, em lote ----------
          O caminho normal é obra a obra, colado no campo de Anotações, e
          continua sendo — publicar é um ato sobre UM texto. Este par
          existe para quem já decidiu sobre a estante inteira.

          Os dois lados não têm o mesmo peso. "Esconder todas" é a saída
          de quem publicou demais e quer tudo fechado AGORA: ele não
          pergunta nada, porque fechar não expõe ninguém e hesitar custa
          caro. "Mostrar todas" pergunta, porque publica de uma vez texto
          que foi escrito quando ninguém ia ler. */}
      <div className="field">
        <span className="rotulo-grupo" id="g-notas-lote">
          Anotações no perfil <span className="label-hint">(todas de uma vez)</span>
        </span>
        <div className="chips" role="group" aria-labelledby="g-notas-lote">
          <button
            type="button"
            className="chip"
            disabled={emLote}
            onClick={() => setConfirmandoLote(true)}
          >
            Mostrar todas no perfil
          </button>
          <button
            type="button"
            className="chip"
            disabled={emLote}
            onClick={() => aplicarLote(false)}
          >
            Esconder todas
          </button>
        </div>
        <p className="label-hint" style={{ marginTop: 6 }}>
          Vale para as obras que já têm anotação escrita. Nenhum texto é criado nem apagado — o que
          muda é quem lê.
        </p>
      </div>

      <hr className="divider" />

      {/* Antes da Estante pública: os dois respondem "quem alcança
          você". Ele some sozinho quando não há ninguém bloqueado, então
          não leva divisor próprio — mesma regra do ListasOrfasCard, no
          painel Seus dados. */}
      <BloqueadosCard />

      <EstantePublicaCard />

      {/* ---------- a confirmação diz o NÚMERO, e não "todas" ----------
          "Publicar todas as anotações?" é uma pergunta que a pessoa
          responde sem saber o tamanho do que aceitou. "43 anotações" ela
          consegue medir contra a própria memória — e é quando alguém lê
          um número maior do que esperava que desiste a tempo.

          O aviso sobre o texto antigo está aqui porque é o risco real: o
          que foi escrito há anos foi escrito achando que ninguém leria. */}
      {confirmandoLote && (
        <Modal
          onClose={() => setConfirmandoLote(false)}
          className="pequeno"
          rotulo="Mostrar todas as anotações no perfil"
        >
          <h2>Mostrar {aPublicar === 1 ? "1 anotação" : `${aPublicar} anotações`} no perfil?</h2>
          {aPublicar === 0 ? (
            <p>
              {comAnotacao === 0
                ? "Você ainda não escreveu nenhuma anotação."
                : "Todas as suas anotações já aparecem no perfil."}
            </p>
          ) : (
            <p>
              Quem abrir seu perfil no app passa a ler esses textos. Inclui anotação antiga, escrita
              quando ninguém ia ler — vale olhar antes. Dá para esconder tudo de novo aqui, mas o
              que já tiver sido lido não volta atrás.
            </p>
          )}
          <div className="modal-actions">
            <button type="button" className="btn-ghost" onClick={() => setConfirmandoLote(false)}>
              {aPublicar === 0 ? "Fechar" : "Cancelar"}
            </button>
            {aPublicar > 0 && (
              <button type="button" className="btn-primary" onClick={() => aplicarLote(true)}>
                Mostrar todas
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
