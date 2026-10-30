import { useEffect, useState } from "react";
import { useStore } from "../../../store/useStore";
import { limparNick } from "../../../lib/helpers";
import CabecalhoPainel from "./CabecalhoPainel";
import ConfirmarDescarte from "./ConfirmarDescarte";
import { useSalvarConta } from "./useSalvarConta";
import { marcarRascunho } from "./rascunho";
import ApagarContaCard from "../ApagarContaCard";
import Avatar from "../../../components/Avatar";
import { IconLapis } from "../../../components/Icons";
import { useTrocarFoto } from "../useTrocarFoto";
import Modal from "../../../components/Modal";
import {
  useDisponibilidadeNick,
  classeDoAvisoNick,
  textoDoAvisoNick,
} from "../../../hooks/useDisponibilidadeNick";

// O mesmo teto que o `useSalvarConta` corta ao gravar.
const LIMITE_BIO = 300;

// ---------- Painel: Sua conta ----------
// Nome, @nick, bio e e-mail — o que a pessoa É para o app —, com o
// "Salvar alterações" logo abaixo dos campos que ele salva, e não a uma
// tela de distância como na coluna única. A lógica de salvar mora no
// `useSalvarConta`, dividido com o painel de Segurança.
//
// ---------- o "Sair da conta" NÃO está aqui ----------
// A tabela de origem o punha neste painel. Ficou no fim do índice
// (ver `IndiceConfig.jsx`), e não nos dois lugares: o
// `sair-uma-porta.test.jsx` exige UMA porta de saída por tela, e um
// "Sair" vermelho a dois dedos de um "Salvar" é o vizinho errado num
// formulário.
export default function PainelConta() {
  const setPainelConfig = useStore((s) => s.setPainelConfig);
  const conta = useSalvarConta();
  const { nome, nick, bio, email, senhaAtual } = conta.campos;
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  const perfil = useStore((s) => s.perfil);
  const foto = useTrocarFoto();
  const [confirmandoRemover, setConfirmandoRemover] = useState(false);
  // O @nick que a pessoa já tem não é "ocupado" por ela mesma.
  const estadoNick = useDisponibilidadeNick(nick, { atual: perfil?.username || null });

  // Voltar com algo digitado pergunta antes; sem nada, só volta.
  const voltar = () => (conta.sujo ? setConfirmandoSaida(true) : setPainelConfig(null));

  // O índice ao lado (no computador) precisa saber se há rascunho antes
  // de trocar o painel — ver `config/rascunho.js`. Zera ao desmontar:
  // painel fechado não tem rascunho.
  useEffect(() => {
    marcarRascunho(conta.sujo);
    return () => marcarRascunho(false);
  }, [conta.sujo]);

  return (
    <div className="config-painel">
      <CabecalhoPainel titulo="Sua conta" onVoltar={voltar} />

      {/* ---------- a foto, crua ----------
          Sem moldura, de propósito: aqui a pessoa escolhe a FOTO, e a
          moldura (que tem painel próprio, em Aparência) atrapalharia ver
          o corte. O lápis diz que ela se troca; tocar na foto ou no lápis
          dá no mesmo. É a mesma troca do Perfil — ver useTrocarFoto. */}
      <div className="field conta-foto">
        <span className="conta-foto-rotulo" id="g-foto">
          Foto de perfil
        </span>
        <div className="conta-foto-linha">
          <Avatar
            classe="perfil-avatar"
            url={perfil?.avatar_url}
            nome={nome}
            aoClicar={foto.abrir}
            rotulo="Trocar foto de perfil"
          >
            <span className="perfil-avatar-editar" aria-hidden="true">
              {foto.enviando ? "…" : <IconLapis />}
            </span>
          </Avatar>
          <span className="label-hint">
            Toque na foto para trocar. A moldura aparece no Perfil.
          </span>
        </div>
        {/* Só com foto: sem ela, a inicial do nome já é o "sem foto". */}
        {perfil?.avatar_url && (
          <button
            type="button"
            className="link-btn conta-foto-remover"
            disabled={foto.enviando}
            onClick={() => setConfirmandoRemover(true)}
          >
            Remover foto
          </button>
        )}
        {foto.campo}
      </div>

      <div className="field">
        <label htmlFor="p-name">Nome de usuário</label>
        <input
          id="p-name"
          value={nome}
          onChange={(e) => conta.setNome(e.target.value)}
          maxLength={30}
        />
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
            onChange={(e) => conta.setNick(limparNick(e.target.value))}
            maxLength={20}
            autoCapitalize="none"
            placeholder="leitor"
            aria-invalid={estadoNick === "ocupado" || estadoNick === "curto"}
            aria-describedby="p-nick-aviso"
          />
        </div>
        {/* A mesma conferência do cadastro (✓, ! e ···), e sempre no DOM
            pelo mesmo motivo de lá: o `aria-live` só anuncia se o
            elemento já existia quando o texto mudou. */}
        <p
          className={`auth-aviso ${classeDoAvisoNick(estadoNick)}`}
          id="p-nick-aviso"
          aria-live="polite"
        >
          {textoDoAvisoNick(estadoNick, nick)}
        </p>
      </div>

      <div className="field">
        <label htmlFor="p-bio">
          Bio <span className="label-hint">(aparece no seu perfil)</span>
        </label>
        <textarea
          id="p-bio"
          value={bio}
          onChange={(e) => conta.setBio(e.target.value)}
          maxLength={LIMITE_BIO}
          placeholder="Conte um pouco sobre você…"
          aria-describedby="p-bio-contador"
        />
        {/* `aria-live` porque o `maxLength` corta em silêncio — o mesmo
            contador do StatusCard. */}
        <p className="status-contador mono" id="p-bio-contador" aria-live="polite">
          {bio.length}/{LIMITE_BIO}
        </p>
      </div>

      <div className="field">
        <label htmlFor="p-email">E-mail da conta</label>
        <input
          id="p-email"
          type="email"
          value={email}
          onChange={(e) => conta.setEmail(e.target.value)}
        />
      </div>

      {/* ---------- a senha atual, só quando o e-mail muda ----------
          Trocar o e-mail muda quem pode reentrar na conta, e por isso
          pede a senha atual (ver `useSalvarConta`). O campo aparece só
          quando há uma troca a confirmar: parado na tela o tempo todo,
          ele dizia à pessoa que salvar o nome pedia senha, e não pede.

          Este campo só CONFERE a senha que existe — é o
          `perfilService.conferirSenha` do hook, e nada de regra de senha
          nova: quem criou a conta antes da regra de letra+número tem uma
          senha que não passaria por ela, e seria recusado com a senha
          certa na mão. */}
      {conta.trocandoEmail && (
        <div className="field">
          <label htmlFor="p-atual">
            Senha atual <span className="label-hint">(para trocar a senha ou o e-mail)</span>
          </label>
          <input
            id="p-atual"
            type="password"
            autoComplete="current-password"
            value={senhaAtual}
            onChange={(e) => conta.setSenhaAtual(e.target.value)}
          />
        </div>
      )}

      <div className="modal-actions">
        {/* Desabilitado enquanto nada mudou: um "Salvar" sempre aceso
            num formulário intocado é um botão que não diz se há o que
            salvar. `sujo` compara com o que a loja tem, então o perfil
            chegando tarde não o acende sozinho. */}
        <button
          type="button"
          className="btn-primary"
          onClick={conta.salvar}
          disabled={conta.salvando || !conta.sujo}
        >
          {conta.salvando ? "Salvando…" : "Salvar alterações"}
        </button>
      </div>

      <hr className="divider" />

      {/* No fim do painel, e separado por uma linha: nada mais nesta tela
          é irreversível. Quem procura isto sabe o que procura; quem não
          procura não deve tropeçar — e agora está dois toques abaixo do
          índice, em vez de no fim da coluna única. É o que a seção 7 do
          `supabase/EXCLUSAO-DE-CONTA.md` pediu. O `id` é o destino da
          busca ("apagar", "excluir"). */}
      <div id="g-apagar">
        <ApagarContaCard />
      </div>

      {confirmandoRemover && (
        <Modal
          onClose={() => setConfirmandoRemover(false)}
          className="pequeno"
          rotulo="Remover foto de perfil"
        >
          <h2>Remover a foto?</h2>
          <p>Seu perfil volta a mostrar a inicial do nome. Dá para pôr outra foto quando quiser.</p>
          <div className="modal-actions">
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setConfirmandoRemover(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className="btn-primary danger"
              onClick={() => {
                setConfirmandoRemover(false);
                foto.remover();
              }}
            >
              Remover
            </button>
          </div>
        </Modal>
      )}

      {confirmandoSaida && (
        <ConfirmarDescarte
          aoFicar={() => setConfirmandoSaida(false)}
          aoDescartar={() => setPainelConfig(null)}
        />
      )}
      {foto.corte}
    </div>
  );
}
