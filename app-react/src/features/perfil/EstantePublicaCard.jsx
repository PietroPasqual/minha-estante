import { useState } from "react";
import { useStore } from "../../store/useStore";
import * as perfilService from "../../services/perfilService";
import { compartilhar } from "../../lib/navegador";
import { ler, escrever } from "../../lib/armazenamento";

// ---------- o token de quem já tinha conta nunca foi girado ----------
// O `share-em-tabela-propria.sql` documenta o vazamento: `perfis.share_id`
// era o token do link, e a política "perfil publico e publico" deixava
// QUALQUER pessoa logada ler a linha inteira de QUALQUER perfil público —
// token junto. Como `visibilidade` nasce `publico`, isso valia para todo
// mundo por padrão.
//
// A migração fechou a porta e MANTEVE o token de todo mundo de propósito,
// para não quebrar link já enviado. Foi a escolha certa: girar o token de
// alguém sem avisar é quebrar em silêncio um link que a pessoa mandou
// para os amigos dela, para consertar um risco que ela não escolheu
// correr. Trocaria um problema por outro, e este é o mais visível dos
// dois.
//
// A consequência que ficou é esta: token colhido ANTES da migração
// continua valendo. Girar resolve, o `girarLinkPublico` existe e está
// logo abaixo — mas girar era opt-in silencioso. Ninguém foi avisado de
// que podia, nem de que havia motivo.
//
// ---------- por que o aviso vai para TODO MUNDO ----------
// A pergunta certa seria avisar só quem tinha conta antes da migração, e
// ela não tem resposta: `perfis_share` tem três colunas (`user_id`,
// `share_id`, `share_enabled`) e nenhuma é data. `perfis` também não tem.
// A única data de criação que existe é a de `auth.users`, que o app não
// lê — é do schema `auth`, fora do PostgREST.
//
// Então não dá para separar os dois grupos de dentro do app, e o desenho
// muda de "avisar quem precisa" para "avisar todo mundo uma vez". A
// última frase do texto existe por causa disso: ela dispensa a pessoa de
// lembrar quando criou a conta.
//
// ---------- a data ----------
// Agosto de 2026, e o mês vem de uma medição, não de memória: o
// `supabase/esquema-atual.sql` é gerado lendo o catálogo do Postgres, é
// datado de 2026-08-20, e já mostra a `perfis_share` existindo e a
// `perfis` SEM `share_id`. Ou seja, as duas partes da migração já tinham
// rodado naquele dia. O histórico do git não ajuda a estreitar isso — ele
// começa em 04/09/2026, depois do fato.
//
// O texto diz "até agosto" e não "até 20 de agosto" porque a data exata
// é mais precisa do que o que se sabe, e porque ninguém lembra o dia em
// que criou uma conta. Errar para o lado de avisar demais é barato aqui;
// para o outro lado, não.
const CHAVE_AVISO = (userId) => `aviso-link-antigo:${userId}`;

// ---------- Estante pública (link só de leitura) ----------
// Ilha independente dentro de Configurações: mexe só no perfil e tem o
// próprio estado de "ocupado". Não recebe prop nenhuma.
export default function EstantePublicaCard() {
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const setPerfil = useStore((s) => s.setPerfil);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [ocupado, setOcupado] = useState(false);
  // Duas etapas para girar o link, e não um `confirm()` do navegador: a
  // ação é irreversível (o endereço antigo morre na hora) e em alguns
  // navegadores dentro de apps o `confirm` é bloqueado — o mesmo motivo
  // que tirou o `prompt()` da meta semanal.
  const [confirmandoGiro, setConfirmandoGiro] = useState(false);
  // Lido uma vez na montagem, e não a cada render: é leitura de
  // localStorage em tela que remonta ao trocar de aba. A chave leva o
  // `user.id` pelo mesmo motivo do `descoberta:` do `lib/gostos.js` —
  // duas contas no mesmo aparelho são duas gavetas, e quem dispensou não
  // dispensou pela outra pessoa.
  const [avisoVisto, setAvisoVisto] = useState(() =>
    user?.id ? ler(CHAVE_AVISO(user.id)) === "1" : true
  );

  const dispensarAviso = () => {
    setAvisoVisto(true);
    if (user?.id) escrever(CHAVE_AVISO(user.id), "1");
  };

  const link = perfil?.share_id
    ? `${location.origin}${location.pathname}?share=${perfil.share_id}`
    : "";

  const girar = async () => {
    if (!confirmandoGiro) {
      setConfirmandoGiro(true);
      return;
    }
    setConfirmandoGiro(false);
    setOcupado(true);
    try {
      const novo = await perfilService.girarLinkPublico(user.id);
      setPerfil(novo);
      mostrarToast("Link novo gerado. O anterior parou de funcionar.");
    } catch (e) {
      mostrarToast("Não consegui gerar um link novo.");
    } finally {
      setOcupado(false);
    }
  };

  const alternar = async () => {
    setOcupado(true);
    try {
      const novo = await perfilService.alternarEstantePublica(user.id);
      setPerfil(novo);
      mostrarToast(novo.share_enabled ? "Estante pública ativada!" : "Estante pública desativada.");
    } catch (e) {
      mostrarToast("Erro ao alterar a estante pública.");
    } finally {
      setOcupado(false);
    }
  };

  // ---------- a folha do sistema, quando existir ----------
  // No celular, copiar é o primeiro de quatro passos ("abra o app, cole,
  // envie"). A folha do sistema faz em um. No PC, e onde a API não
  // existe, o `compartilhar` cai sozinho no copiar de sempre.
  //
  // Os quatro retornos viram três respostas na tela: quem compartilhou
  // já viu o app de destino abrir e não precisa de aviso; quem cancelou
  // desistiu de propósito, e um toast ali seria discordar dela.
  const copiar = async () => {
    const r = await compartilhar({
      titulo: "Estanty",
      texto: "Minha estante no Estanty",
      url: link,
    });
    if (r === "compartilhado" || r === "cancelado") return;
    mostrarToast(
      r === "copiado" ? "Link copiado!" : "Não consegui copiar — selecione e copie o link acima."
    );
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-publica">
        Estante pública <span className="label-hint">(link só de leitura)</span>
      </span>
      <div className="chips" role="group" aria-labelledby="g-publica">
        <button
          type="button"
          className={`chip ${perfil?.share_enabled ? "on c-fav" : ""}`}
          onClick={alternar}
          disabled={ocupado}
        >
          {perfil?.share_enabled ? "Ativada" : "Desativada"}
        </button>
      </div>
      {!avisoVisto && link && (
        <div className="aviso-link-antigo">
          <p>
            Até agosto de 2026, o endereço da estante pública podia ser visto por outras pessoas com
            conta no Estanty, mesmo sem você ter mandado o link para ninguém. Se a sua conta é dessa
            época, gerar um link novo resolve — o antigo para de funcionar na hora, e vale gerar
            mesmo se você não lembrar quando criou a conta.
          </p>
          <button type="button" className="link-btn" onClick={dispensarAviso}>
            Entendi
          </button>
        </div>
      )}
      {perfil?.share_enabled && link && (
        <div className="share-row">
          <input className="share-input mono" readOnly value={link} />
          <button type="button" className="btn-ghost" onClick={copiar}>
            Copiar
          </button>
        </div>
      )}
      {/* ---------- "o que um estranho vê agora?" ----------
          A maior dúvida de quem mexe em privacidade. O próprio link,
          numa aba nova: é exatamente a página que quem recebe o link
          abre, sem nada da sessão do dono por cima. */}
      {perfil?.share_enabled && link && (
        <a className="link-btn ver-como-visitante" href={link} target="_blank" rel="noopener">
          Ver como visitante ↗
        </a>
      )}
      {/* ---------- girar não pode depender do interruptor ----------
          Este bloco pedia `share_enabled` junto com o link, e o efeito
          era que o botão de girar SUMIA exatamente para quem mais
          precisa dele. O `share-em-tabela-propria.sql` descreve o risco
          nessas palavras: "o problema é o DIA em que a pessoa liga o
          compartilhamento — quem colheu o token antes entra sem nunca
          ter recebido link". Ou seja, quem está com a estante desligada
          é justamente quem ainda pode agir ANTES de a porta abrir.

          Com o botão preso ao interruptor, o único caminho para essa
          pessoa era ligar, girar e desligar — publicar a estante com o
          token velho, ainda que por segundos, para poder trocá-lo. O
          aviso acima diz "gerar um link novo resolve", e a frase só é
          verdade se houver botão.

          Girar com a estante desligada não tem custo: nada está
          publicado, e o endereço novo é o que valerá quando ela ligar.
          Isto INVERTE uma asserção do `girar-link.test.jsx`, e a
          inversão está lá escrita. */}
      {link && (
        <>
          <button
            type="button"
            className={`link-btn apoio-girar ${confirmandoGiro ? "confirmando" : ""}`}
            onClick={girar}
            disabled={ocupado}
          >
            {confirmandoGiro ? "Confirmar? O link atual para de funcionar" : "Gerar novo link"}
          </button>
          {confirmandoGiro && (
            <button
              type="button"
              className="link-btn"
              onClick={() => setConfirmandoGiro(false)}
              disabled={ocupado}
            >
              Cancelar
            </button>
          )}
        </>
      )}
    </div>
  );
}
