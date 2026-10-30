import { aplicarPreferenciaTema } from "../../../lib/helpers";
import { useTema } from "../../../hooks/useTema";
import { useStore } from "../../../store/useStore";
import { IconOrdenar } from "../../../components/Icons";
import CabecalhoPainel from "./CabecalhoPainel";
import AparenciaDaEstante from "./AparenciaDaEstante";
import MolduraCard from "./MolduraCard";
import InsigniasCard from "./InsigniasCard";
import StatusCard from "./StatusCard";
import LendoAgoraCard from "./LendoAgoraCard";
import VitrinesCard from "./VitrinesCard";
import PreferenciasDaEstante from "./PreferenciasDaEstante";
import BannerCard from "./BannerCard";
import TituloCard from "../TituloCard";

// ---------- Painel: Aparência ----------
// Duas metades, com título cada uma.
//
// "Neste aparelho": tema, anotação no card, dicas e aba inicial. Gravam
// na hora e só no aparelho — um botão de salvar depois seria pedir
// confirmação do que a pessoa já está olhando.
//
// "No seu perfil": tudo o que vai para o banco e aparece para quem
// visita. Abre com a prévia presa no topo (ver AparenciaDaEstante), e os
// cartões de identidade — moldura, banner, título, insígnias, status,
// vitrines — entram DENTRO dela, para a prévia acompanhar cada escolha.
const TEMAS = [
  ["light", "☀️ Claro"],
  ["dark", "🌙 Escuro"],
  ["sistema", "💻 Do aparelho"],
];

export default function PainelAparencia() {
  const { preferencia: tema } = useTema();
  const mostrarNotas = useStore((s) => s.mostrarNotasNoCard);
  const setMostrarNotas = useStore((s) => s.setMostrarNotasNoCard);
  const abrirOrdemModulos = useStore((s) => s.abrirOrdemModulos);

  return (
    <div className="config-painel">
      <CabecalhoPainel titulo="Aparência" />

      {/* ---------- duas metades, e a régua entre elas ----------
          Em cima, o que muda só o que VOCÊ vê, neste aparelho. Embaixo,
          o que vai para quem visita. Eram nove blocos numa coluna só, e
          a pessoa não tinha como saber de qual lado cada um estava. */}
      <h3 className="config-secao-titulo">Neste aparelho</h3>

      <div className="field">
        {/* "Tema", e não "Aparência": o painel já se chama Aparência no
            `h2` logo acima, e o rótulo do grupo repetindo o título era a
            mesma palavra duas vezes a 30px de distância. */}
        <span className="rotulo-grupo" id="g-aparencia">
          Tema
        </span>
        {/* Três escolhas, e não um botão que alterna: "acompanhar o
            aparelho" é o que vale para quem nunca tocou aqui, e o botão
            de dois estados não tinha como devolver a pessoa para ele. */}
        <div className="chips grade-3" role="group" aria-labelledby="g-aparencia">
          {TEMAS.map(([id, rotulo]) => (
            <button
              key={id}
              type="button"
              className={`chip ${tema === id ? "on" : ""}`}
              aria-pressed={tema === id}
              onClick={() => aplicarPreferenciaTema(id)}
            >
              {rotulo}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <span className="rotulo-grupo" id="g-notas-card">
          Anotações na estante
        </span>
        <div className="chips" role="group" aria-labelledby="g-notas-card">
          {/* Mesmo desenho dos interruptores do painel Privacidade: um
              `chip` com `aria-pressed`, que é o que faz o leitor de tela
              anunciar "pressionado" em vez de ler um botão cujo rótulo
              não diz em que estado ele está. */}
          <button
            type="button"
            className={`chip ${mostrarNotas ? "on" : ""}`}
            aria-pressed={mostrarNotas}
            onClick={() => setMostrarNotas(!mostrarNotas)}
          >
            Mostrar anotações no card
          </button>
        </div>
        {/* A frase existe para responder a pergunta que o interruptor
            levanta: desligar apaga o que eu escrevi? Não. Sem ela, a
            resposta honesta só aparece depois de desligar e ir conferir
            na obra. */}
        <p className="label-hint" style={{ marginTop: 6 }}>
          Desligado, o card da estante fica sem a anotação. O texto continua guardado e continua no
          formulário da obra.
        </p>
      </div>

      <PreferenciasDaEstante />

      <hr className="divider" />

      <h3 className="config-secao-titulo">No seu perfil</h3>

      <div className="field">
        <span className="rotulo-grupo" id="g-organizar-perfil">
          Organização do perfil
        </span>
        <div className="chips" role="group" aria-labelledby="g-organizar-perfil">
          <button type="button" className="chip" onClick={abrirOrdemModulos}>
            <IconOrdenar aria-hidden="true" />
            Arrumar o perfil
          </button>
        </div>
        <p className="label-hint" style={{ marginTop: 6 }}>
          Escolha a ordem dos módulos e quais partes aparecem para você e para quem visitar seu
          perfil.
        </p>
      </div>

      <hr className="divider" />

      {/* A prévia presa no topo abre esta seção, e a cor vem antes da
          moldura (que a usa como padrão). Os cartões abaixo entram NO
          MEIO dela, para a prévia acompanhar cada escolha — ver o
          cabeçalho de AparenciaDaEstante. */}
      <AparenciaDaEstante>
        <hr className="divider" />
        <MolduraCard />
        <hr className="divider" />
        <BannerCard />
        <hr className="divider" />
        <TituloCard emConfig />
        <hr className="divider" />
        <InsigniasCard />
        <hr className="divider" />
        <StatusCard />
        <hr className="divider" />
        <LendoAgoraCard />
        <hr className="divider" />
        {/* As três num cartão só, sem régua entre elas: são uma pergunta
            com três respostas ("o que o seu perfil mostra além do
            acervo?"), e três réguas fariam o painel parecer seis
            assuntos. */}
        <VitrinesCard />
        <hr className="divider" />
      </AparenciaDaEstante>
    </div>
  );
}
