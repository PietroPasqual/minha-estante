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
import GrupoConfig from "./GrupoConfig";
import Interruptor from "./Interruptor";
import { molduraPorId } from "../../../lib/molduras";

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
  const perfil = useStore((s) => s.perfil);

  // O resumo de cada grupo fechado: o valor de agora, para a pessoa saber
  // o que tem lá dentro sem abrir.
  const moldura = molduraPorId(perfil?.moldura);
  const resumoFoto = [moldura ? `Moldura ${moldura.nome}` : "Sem moldura"]
    .concat(perfil?.banner_url ? "com banner" : "sem banner")
    .join(" · ");
  const nInsignias = (perfil?.insignias || []).length;
  const status = [perfil?.status_emoji, perfil?.status_texto].filter(Boolean).join(" ");
  const resumoNome = [
    perfil?.titulo || "Leitor",
    nInsignias === 1 ? "1 insígnia" : `${nInsignias} insígnias`,
    status || "sem status",
  ].join(" · ");

  return (
    <div className="config-painel painel-aparencia">
      <CabecalhoPainel titulo="Aparência" />

      {/* ---------- duas metades ----------
          Em cima, o que muda só o que VOCÊ vê, neste aparelho. Embaixo,
          o que vai para quem visita — em grupos recolhíveis, porque eram
          onze controles numa coluna só. */}
      <h3 className="config-secao-titulo">Neste aparelho</h3>

      <div className="field">
        {/* "Tema", e não "Aparência": o painel já se chama Aparência no
            `h2` logo acima. Três escolhas num controle segmentado:
            "acompanhar o aparelho" é o que vale para quem nunca tocou
            aqui, e o botão de dois estados não tinha como devolver a
            pessoa para ele. */}
        <span className="rotulo-grupo" id="g-aparencia">
          Tema
        </span>
        <div className="segmentado" role="group" aria-labelledby="g-aparencia">
          {TEMAS.map(([id, rotulo]) => (
            <button
              key={id}
              type="button"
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
        <Interruptor ligado={mostrarNotas} aoTrocar={() => setMostrarNotas(!mostrarNotas)}>
          Mostrar anotações no card
        </Interruptor>
        {/* A frase responde a pergunta que o interruptor levanta:
            desligar apaga o que eu escrevi? Não. */}
        <p className="label-hint" style={{ marginTop: 6 }}>
          Desligado, o card fica sem a anotação — o texto continua guardado no formulário da obra.
        </p>
      </div>

      <PreferenciasDaEstante />

      <hr className="divider" />

      {/* O cabeçalho da metade pública, a prévia e os grupos moram no
          AparenciaDaEstante; o "Arrumar o perfil" entra logo abaixo da
          prévia, e os grupos de identidade e vitrines entram entre a cor
          e os destaques — a mesma ordem em que aparecem no perfil. */}
      <AparenciaDaEstante
        topo={
          <div className="field aparencia-arrumar">
            <span className="rotulo-grupo" id="g-organizar-perfil">
              Organização do perfil
            </span>
            <button type="button" className="chip" onClick={abrirOrdemModulos}>
              <IconOrdenar aria-hidden="true" />
              Arrumar o perfil
            </button>
            <p className="label-hint">Ordem dos blocos e o que aparece no seu perfil.</p>
          </div>
        }
      >
        <GrupoConfig titulo="Foto e moldura" resumo={resumoFoto}>
          <MolduraCard />
          <BannerCard />
        </GrupoConfig>
        <GrupoConfig titulo="Ao lado do seu nome" resumo={resumoNome}>
          <TituloCard emConfig />
          <InsigniasCard />
          <StatusCard />
        </GrupoConfig>
        <GrupoConfig
          titulo="Blocos do perfil"
          resumo="Lendo agora, obra da vez, maratona e lista em destaque"
        >
          <LendoAgoraCard />
          <VitrinesCard />
        </GrupoConfig>
      </AparenciaDaEstante>
    </div>
  );
}
