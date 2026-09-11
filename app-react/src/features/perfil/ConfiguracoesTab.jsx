import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import * as perfilService from "../../services/perfilService";
import { limparNick, temaAtual, aplicarTema } from "../../lib/helpers";
import { podePublicar, TIPOS_PADRAO } from "../../lib/feed";
import { visibilidadeDe, estanteVisivelDe } from "../../lib/relacao";
import { IconOlho, IconSair } from "../../components/Icons";
import { mensagemDeAuth } from "../../lib/erroAuth";
import { problemaNaSenha, DICA_SENHA, MINIMO_SENHA } from "../../lib/senha";
import AvisosCard from "./AvisosCard";
import EstantePublicaCard from "./EstantePublicaCard";
import ListasOrfasCard from "./ListasOrfasCard";
import BackupCard from "./BackupCard";
import ImportarCard from "./ImportarCard";
import CapasCard from "./CapasCard";
import ApagarContaCard from "./ApagarContaCard";
import { recusaDeIdentidade } from "../../lib/moderacao";
import BloqueadosCard from "./BloqueadosCard";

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

// ---------- o que dizer quando metade passou ----------
// A conta (Auth) e o perfil (`perfis`) são dois sistemas. Quando o
// primeiro passa e o segundo falha, "Não foi possível salvar" é mentira
// sobre a senha, que já é outra — e é a mentira mais cara que esta tela
// pode contar: a pessoa fecha o app achando que a senha velha ainda
// serve. A mensagem tem de nomear o que mudou e o que não.
const avisoParcial = ({ senha, email }) => {
  // Escrito caso a caso por causa da concordância: "senha" pede
  // "alterada" e "e-mail" pede "alterado".
  const inicio =
    senha && email
      ? "sua senha e seu e-mail já foram alterados"
      : senha
        ? "sua senha já foi alterada"
        : email
          ? "seu e-mail já foi alterado"
          : "o nome da conta já foi alterado";
  return `Atenção: ${inicio}, mas o perfil (nome, @nick e bio) não foi salvo. Tente salvar de novo.`;
};

// ---------- Aba Configurações ----------
// Aqui fica só a CONTA: nome, @nick, bio, e-mail, senha e tema. Avisos,
// estante pública e backup viraram cartões próprios — cada um tem estado
// e serviço só seus, então não precisam de nada daqui e não recebem prop.
export default function ConfiguracoesTab() {
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const setPerfil = useStore((s) => s.setPerfil);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const setUser = useStore((s) => s.setUser);
  const sairDaConta = useStore((s) => s.sairDaConta);
  const saindo = useStore((s) => s.saindo);

  const [nome, setNome] = useState(user?.user_metadata?.display_name || "");
  const [nick, setNick] = useState(perfil?.username || "");
  const [bio, setBio] = useState(perfil?.bio || "");
  const [email, setEmail] = useState(user?.email || "");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [nova, setNova] = useState("");
  const [nova2, setNova2] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [tema, setTema] = useState(temaAtual());
  const [salvando, setSalvando] = useState(false);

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
  // Mesmo desenho do interruptor do feed logo abaixo: grava na hora,
  // sem esperar "Salvar alterações" — um controle de privacidade que só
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

  // O perfil vem do banco DEPOIS que a tela monta. Como estes campos só
  // liam o valor inicial, abrir Configurações nesse intervalo mostrava
  // @nick e bio em branco — e "Salvar alterações" gravava o branco por
  // cima da bio que estava lá. Só preenche o que ainda está vazio, para
  // nunca atropelar o que a pessoa digitou.
  useEffect(() => {
    if (!perfil) return;
    setNick((v) => v || perfil.username || "");
    setBio((v) => v || perfil.bio || "");
    setNome((v) => v || perfil.display_name || "");
  }, [perfil]);

  const salvar = async () => {
    if (!nome.trim()) {
      mostrarToast("O nome de usuário não pode ficar vazio.");
      return;
    }

    const trocandoEmail = email.trim() && email.trim() !== user?.email;

    // ---------- a senha atual guarda as duas trocas ----------
    // Trocar o e-mail muda para onde vai a recuperação de senha, ou
    // seja, muda quem pode reentrar na conta. Isso pedia a senha atual
    // tanto quanto trocar a senha pede — e não pedia.
    if (nova || nova2 || trocandoEmail) {
      // A regra mora em lib/senha.js e espelha a do servidor. Aqui só
      // havia o tamanho — e com "Letters and digits" ligado no painel,
      // uma senha só de letras passava por esta tela e era recusada lá,
      // depois da viagem.
      if (nova || nova2) {
        const problema = problemaNaSenha(nova);
        if (problema) {
          mostrarToast(problema);
          return;
        }
        if (nova !== nova2) {
          mostrarToast("As senhas não conferem.");
          return;
        }
      }
      if (!senhaAtual) {
        mostrarToast("Digite a senha atual para confirmar a troca.");
        return;
      }
      const ok = await perfilService.conferirSenha(user.email, senhaAtual);
      if (!ok) {
        mostrarToast("Senha atual incorreta.");
        return;
      }
    }

    setSalvando(true);
    // Qual etapa da conta já passou quando o perfil falhar. Ver o
    // comentário depois do `atualizarConta`.
    let contaFeita = null;
    try {
      // O @nick é conferido ANTES de mexer na conta. Ao contrário, uma
      // troca de senha já tinha ido para o servidor quando o nick vinha
      // ocupado — a mensagem dizia só "@ já está em uso" e a pessoa saía
      // achando que nada havia mudado, mas a senha era outra.
      const campos = { display_name: nome.trim(), bio: bio.trim().slice(0, 300) };
      const limpo = limparNick(nick);

      // Nome, @nick e bio aparecem para estranhos sem que ninguém precise
      // abrir uma conversa — são as primeiras coisas que um revisor de
      // loja vê. O filtro já valia para chat, comentário, post, resenha e
      // legenda; faltava justamente onde é mais visível.
      const recusa =
        recusaDeIdentidade("O nome", campos.display_name) ||
        recusaDeIdentidade("A bio", campos.bio) ||
        recusaDeIdentidade("O @nick", limpo);
      if (recusa) {
        mostrarToast(recusa);
        return;
      }

      if (limpo && limpo !== (perfil?.username || "")) {
        if (limpo.length < 3) {
          mostrarToast("O @nick precisa ter ao menos 3 caracteres.");
          return;
        }
        if (!(await perfilService.nickDisponivel(limpo))) {
          mostrarToast(`O @${limpo} já está em uso — escolha outro.`);
          return;
        }
        campos.username = limpo;
      }

      const atualizado = await perfilService.atualizarConta({
        displayName: nome.trim(),
        novoEmail: trocandoEmail ? email.trim() : undefined,
        novaSenha: nova || undefined,
      });

      // ---------- daqui para baixo a CONTA já mudou ----------
      // Auth e `perfis` são dois sistemas e não uma transação. Se a
      // gravação do perfil falhar agora, a senha e o e-mail já foram —
      // e o `catch` dizia "Não foi possível salvar", que a pessoa lê
      // como "nada mudou". Ela saía sem saber que a senha era outra.
      contaFeita = { senha: !!nova, email: !!trocandoEmail };
      // Reler o Auth: o `user` da loja ainda tem o nome antigo, e a tela
      // toda se desenha a partir dele.
      if (atualizado) setUser(atualizado);
      // E limpar os campos de senha: numa segunda tentativa, `senhaAtual`
      // já é a senha ANTIGA — a conferência recusaria com "Senha atual
      // incorreta", e a pessoa não teria como entender por quê.
      setSenhaAtual("");
      setNova("");
      setNova2("");

      setPerfil(await perfilService.salvarPerfil(user.id, campos));
      mostrarToast(
        trocandoEmail
          ? "Perfil atualizado! Confira seu e-mail antigo para confirmar a troca."
          : nova
            ? "Perfil e senha atualizados!"
            : "Perfil atualizado!"
      );
    } catch (e) {
      // A tradução do "same password" morava aqui, escrita à mão, e só
      // aqui — a tela de entrada mostrava o inglês cru. Agora as duas
      // passam por lib/erroAuth.js, que é onde entrou também a recusa de
      // senha vazada. Ver o cabeçalho de lá.
      mostrarToast(
        contaFeita ? avisoParcial(contaFeita) : mensagemDeAuth(e, "Não foi possível salvar.")
      );
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="config-tab">
      <div className="field">
        <label htmlFor="p-name">Nome de usuário</label>
        <input id="p-name" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={30} />
      </div>

      <div className="field">
        <label htmlFor="p-nick">
          Seu @nick <span className="label-hint">(único, para amigos te acharem)</span>
        </label>
        <div className="name-row">
          <span className="nick-prefix">@</span>
          <input
            id="p-nick"
            value={nick}
            onChange={(e) => setNick(limparNick(e.target.value))}
            maxLength={20}
            autoCapitalize="none"
            placeholder="pietro_leitor"
          />
        </div>
      </div>

      <div className="field">
        <label htmlFor="p-bio">
          Bio <span className="label-hint">(aparece no seu perfil)</span>
        </label>
        <textarea
          id="p-bio"
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          maxLength={300}
          placeholder="Conte um pouco sobre você…"
        />
      </div>

      <div className="field">
        <label htmlFor="p-email">E-mail da conta</label>
        <input id="p-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>

      <hr className="divider" />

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
            logo abaixo nesta mesma tela. Sem esta frase, "Só eu" seria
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

      <div className="field">
        <label htmlFor="p-atual">
          Senha atual <span className="label-hint">(para trocar a senha ou o e-mail)</span>
        </label>
        <input
          id="p-atual"
          type="password"
          autoComplete="current-password"
          value={senhaAtual}
          onChange={(e) => setSenhaAtual(e.target.value)}
        />
      </div>
      <div className="field">
        <label htmlFor="p-pass">
          Nova senha <span className="label-hint">(deixe em branco para não alterar)</span>
        </label>
        <div className="pass-wrap">
          <input
            id="p-pass"
            type={verSenha ? "text" : "password"}
            autoComplete="new-password"
            minLength={MINIMO_SENHA}
            value={nova}
            onChange={(e) => setNova(e.target.value)}
            placeholder={DICA_SENHA}
          />
          <button
            type="button"
            className={`pass-eye ${verSenha ? "on" : ""}`}
            onClick={() => setVerSenha(!verSenha)}
            aria-label="Mostrar ou ocultar a senha"
          >
            <IconOlho />
          </button>
        </div>
      </div>
      <div className="field">
        <label htmlFor="p-pass2">Confirmar nova senha</label>
        <input
          id="p-pass2"
          type="password"
          autoComplete="new-password"
          value={nova2}
          onChange={(e) => setNova2(e.target.value)}
        />
      </div>

      <hr className="divider" />

      <div className="field">
        <span className="rotulo-grupo" id="g-aparencia">
          Aparência
        </span>
        <div className="chips" role="group" aria-labelledby="g-aparencia">
          <button
            type="button"
            className="chip"
            onClick={() => {
              const t = tema === "dark" ? "light" : "dark";
              aplicarTema(t);
              setTema(t);
            }}
          >
            {tema === "dark" ? "🌙 Tema escuro" : "☀️ Tema claro"}
          </button>
        </div>
      </div>

      <hr className="divider" />

      <AvisosCard />

      {/* Junto do Avisos e antes da Estante pública: os três respondem
          "quem alcança você". Ele some sozinho quando não há ninguém
          bloqueado, então não leva divisor próprio — mesma regra do
          ListasOrfasCard logo abaixo. */}
      <BloqueadosCard />

      <hr className="divider" />

      <EstantePublicaCard />

      {/* Some sozinho quando não há órfã, então não leva divisor próprio:
          um <hr> solto acima de nada é pior do que a falta dele. */}
      <ListasOrfasCard />

      <hr className="divider" />

      <BackupCard />

      <ImportarCard />

      {/* Logo abaixo do Importar, e não em outro canto: quem acabou de
          trazer a lista de outro site é exatamente quem fica com obra
          sem capa. O conserto tem de estar onde o problema nasce. */}
      <CapasCard />

      <div className="modal-actions">
        <button type="button" className="btn-primary" onClick={salvar} disabled={salvando}>
          {salvando ? "Salvando…" : "Salvar alterações"}
        </button>
      </div>

      <button type="button" className="btn-sair-perfil" onClick={sairDaConta} disabled={saindo}>
        <IconSair /> {saindo ? "Saindo…" : "Sair da conta"}
      </button>

      {/* Depois do "Sair", e separado por uma linha: nada mais nesta tela
          é irreversível. Quem procura isto sabe o que procura; quem não
          procura não deve tropeçar. É o que a seção 7 do
          `supabase/EXCLUSAO-DE-CONTA.md` pediu. */}
      <ApagarContaCard />
    </div>
  );
}
