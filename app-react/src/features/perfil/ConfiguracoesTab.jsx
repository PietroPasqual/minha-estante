import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import { useTelaLarga } from "../../hooks/useTelaLarga";
import IndiceConfig from "./config/IndiceConfig";
import ConfirmarDescarte from "./config/ConfirmarDescarte";
import { haRascunho } from "./config/rascunho";
import { LARGURA_DUPLA } from "./config/largura";
import PainelConta from "./config/PainelConta";
import PainelSeguranca from "./config/PainelSeguranca";
import PainelPrivacidade from "./config/PainelPrivacidade";
import PainelNotificacoes from "./config/PainelNotificacoes";
import PainelAparencia from "./config/PainelAparencia";
import PainelDados from "./config/PainelDados";

// ---------- Aba Configurações ----------
// Era uma coluna só, de 555 linhas: nome, @nick, bio, e-mail, dois
// controles de visibilidade, o feed, três campos de senha, o tema e
// sete cartões, com um único "Salvar alterações" a uma tela de
// distância dos campos que ele salva. Virou um índice com seis
// categorias (`config/IndiceConfig.jsx`) e um painel por categoria
// (`config/Painel*.jsx`), na organização da tela de Configurações do X.
//
// Este arquivo é só o roteador: qual painel está aberto mora na loja
// (`painelConfig`), porque ele entra no endereço e o Voltar do aparelho
// precisa fechá-lo — ver `useRota.js`.
//
// ---------- duas formas, um estado ----------
// No celular o painel SUBSTITUI o índice, e o "← Configurações" volta.
// No computador (a partir de `LARGURA_DUPLA`) os dois ficam lado a lado,
// como a tela do X: o índice à esquerda com a linha aberta marcada, o
// painel à direita, sem botão de voltar. A primeira versão desenhava a
// forma do celular em qualquer largura, e a 1440px isso era seis linhas
// numa tela vazia, um toque, e um formulário de 1100px de largura
// noutra tela vazia.
//
// Sem painel escolhido, o computador mostra "Sua conta" — a primeira
// linha — em vez de uma coluna direita em branco. Só na tela: a loja e
// o endereço continuam sem painel, então o Voltar do navegador não ganha
// um degrau que a pessoa não pediu.
const PAINEIS = {
  conta: PainelConta,
  seguranca: PainelSeguranca,
  privacidade: PainelPrivacidade,
  notificacoes: PainelNotificacoes,
  aparencia: PainelAparencia,
  dados: PainelDados,
};

// Sem os desabilitados: o primeiro botão de um grupo pode ser o "↑" do
// primeiro item, que não sobe — e foco num botão desabilitado não pega.
const FOCAVEL = ["input", "textarea", "select", "button"]
  .map((t) => `${t}:not(:disabled)`)
  .join(", ");

// ---------- pousar num campo, vindo da busca ----------
// O resultado da busca promete "Trocar a senha, em Segurança", e tocar
// nele tem de deixar a pessoa NO campo — não no topo do painel, com o
// campo em algum lugar abaixo. O `id` vem de `termos.js`; quando ele é
// o rótulo de um grupo (um `span`, que não recebe foco), o foco vai para
// o primeiro controle do `.field` em volta.
//
// `scrollIntoView` é opcional porque o jsdom não o tem; o foco basta
// para o navegador rolar até o campo de qualquer forma.
function irAoCampo(id) {
  const el = document.getElementById(id);
  if (!el) return;
  // O campo pode morar num grupo recolhido da Aparência (GrupoConfig):
  // abre todos os `<details>` em volta antes de rolar e focar.
  for (let d = el.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
  const alvo = el.matches(FOCAVEL)
    ? el
    : el.querySelector(FOCAVEL) || el.closest(".field")?.querySelector(FOCAVEL);
  (alvo || el).scrollIntoView?.({ block: "center" });
  alvo?.focus();
  // ---------- e mostrar onde pousou ----------
  // Num grupo de chips, o foco no primeiro botão passa despercebido num
  // painel longo. A borda pulsa uma vez em volta do `.field` inteiro e
  // sai sozinha; ver `.campo-destacado` no perfil.css.
  const caixa = el.closest(".field") || el;
  caixa.classList.remove("campo-destacado");
  void caixa.offsetWidth; // reinicia a animação se a mesma busca vier duas vezes
  caixa.classList.add("campo-destacado");
  setTimeout(() => caixa.classList.remove("campo-destacado"), DURACAO_DESTAQUE);
}

const DURACAO_DESTAQUE = 1500;

export default function ConfiguracoesTab() {
  const painel = useStore((s) => s.painelConfig);
  const setPainelConfig = useStore((s) => s.setPainelConfig);
  const larga = useTelaLarga(LARGURA_DUPLA);

  // De qual linha a pessoa saiu (para o foco voltar a ela) e em qual
  // campo a busca pediu para pousar. Estado, e não `ref`: os dois são
  // lidos no desenho e num efeito, e um `ref` lido durante o desenho é
  // o que a regra `react-hooks/refs` existe para impedir.
  const [veioDe, setVeioDe] = useState(null);
  const [alvo, setAlvo] = useState(null);
  // O destino que está esperando "Descartar alterações?" — só no
  // computador, onde trocar de linha troca o painel por baixo de um
  // formulário que pode ter rascunho (ver `config/rascunho.js`).
  const [pendente, setPendente] = useState(null);

  const abrir = (nome, campo) => {
    setVeioDe(nome);
    setAlvo(campo ? { painel: nome, campo } : null);
    setPainelConfig(nome);
  };

  const aoAbrir = (nome, campo) => {
    if (larga && haRascunho() && nome !== (painel || "conta")) setPendente({ nome, campo });
    else abrir(nome, campo);
  };

  // Depois do painel montar — e depois do `CabecalhoPainel` ter levado
  // o foco ao título, que é o efeito do filho e roda antes deste.
  useEffect(() => {
    if (painel && alvo && alvo.painel === painel) irAoCampo(alvo.campo);
  }, [painel, alvo]);

  // O mesmo pouso, pedido de FORA: os atalhos ✎ do Perfil
  // (`abrirConfigEm`). Um quadro depois, para o painel já ter desenhado
  // o campo; e limpo logo, para voltar ao painel depois não pular de novo.
  const campoDeFora = useStore((s) => s.campoConfig);
  const limparCampoConfig = useStore((s) => s.limparCampoConfig);
  useEffect(() => {
    if (!painel || !campoDeFora) return;
    const t = setTimeout(() => {
      irAoCampo(campoDeFora);
      limparCampoConfig();
    }, 0);
    return () => clearTimeout(t);
  }, [painel, campoDeFora, limparCampoConfig]);

  // No computador sempre há um painel na tela: o escolhido, ou o
  // primeiro. `key` no painel: "Sua conta" mostrado por falta de escolha
  // e "Sua conta" escolhido são o mesmo componente, e sem a chave o
  // React o manteria montado — o que está certo, e é o que a chave
  // garante ao trocar SÓ quando o nome muda.
  const ativo = painel || (larga ? "conta" : null);
  const Painel = ativo ? PAINEIS[ativo] : null;

  if (larga) {
    return (
      <div className="config-tab config-dupla">
        <IndiceConfig aoAbrir={aoAbrir} focarLinha={veioDe} ativo={ativo} />
        <div className="config-dupla-painel">
          <Painel key={ativo} />
        </div>
        {pendente && (
          <ConfirmarDescarte
            aoFicar={() => setPendente(null)}
            aoDescartar={() => {
              abrir(pendente.nome, pendente.campo);
              setPendente(null);
            }}
          />
        )}
      </div>
    );
  }

  return (
    <div className="config-tab">
      {Painel ? <Painel /> : <IndiceConfig aoAbrir={aoAbrir} focarLinha={veioDe} />}
    </div>
  );
}
