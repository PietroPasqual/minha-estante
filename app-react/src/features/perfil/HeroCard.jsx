import { useEffect, useRef, useState } from "react";
import { useCampos } from "../../store/useCampos";
import * as perfilService from "../../services/perfilService";
import * as avatarService from "../../services/avatarService";
import AvatarCropModal from "./AvatarCropModal";
import NomeComSelo from "../../components/NomeComSelo";
import { IconLapis } from "../../components/Icons";
import Avatar from "../../components/Avatar";
import { molduraEmUso } from "../../lib/molduras";
import { calcularStats } from "../../lib/conquistas";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";
import { insigniasEmUso } from "../../lib/insignias";
import { statusEmUso } from "../../lib/status";
import NivelBarra from "./NivelBarra";
import { useEstatisticas } from "../../hooks/useEstatisticas";

// O formato do navegador em pt-BR sai "10 de jun. de 2026" e não cabe
// numa linha das caixinhas — quebrava no meio e deixava tudo torto.
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const dois = (n) => String(n).padStart(2, "0");

const dataDe = (iso) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
};

const fmtData = (iso) => {
  const d = dataDe(iso);
  return d ? `${d.getDate()} ${MESES[d.getMonth()]} ${d.getFullYear()}` : "—";
};

// "última vez online" quase sempre é deste ano: repetir o ano só fazia a
// linha quebrar dentro da caixinha
const fmtDataHora = (iso) => {
  const d = dataDe(iso);
  if (!d) return "—";
  const dia =
    d.getFullYear() === new Date().getFullYear()
      ? `${d.getDate()} ${MESES[d.getMonth()]}`
      : fmtData(iso);
  return `${dia} · ${dois(d.getHours())}:${dois(d.getMinutes())}`;
};

// ---------- Cartão principal: avatar, nome, bio e atividade real ----------
export default function HeroCard({ amigosCount, obrasCount }) {
  const { user, perfil, setPerfil, mostrarToast, leituras, moldurasCedidas } = useCampos(
    "user",
    "perfil",
    "setPerfil",
    "mostrarToast",
    "leituras",
    "moldurasCedidas"
  );
  // Os quatro totais do nível vêm do BANCO, e não das `leituras` daqui:
  // a loja só guarda os últimos seis meses, então uma conta local daria
  // ao dono um nível MENOR do que o que o perfil dele mostra aos outros.
  // É a mesma escolha da "Maior maratona" — e, como o hook compartilha a
  // promessa, os dois blocos custam uma ida só.
  const { numeros } = useEstatisticas(user && user.id);

  // ---------- aqui a moldura É recalculada ----------
  // Este é o perfil do DONO, e as obras e leituras dele estão na loja.
  // O banco guarda a escolha; o direito de usá-la vem daqui, a cada
  // desenho. Apagar obras derruba "Colecionador" e com ele a Pontilhada
  // — e o dono vê isso acontecer, ao contrário de quem o visita.
  const obrasDaLoja = useObrasAtivas();
  const stats = calcularStats(obrasDaLoja, leituras);
  const arquivoRef = useRef(null);
  const [enviando, setEnviando] = useState(false);
  const [bioAberta, setBioAberta] = useState(false);
  const [fotoParaCortar, setFotoParaCortar] = useState(null);

  const nome = user?.user_metadata?.display_name || perfil?.username || "Leitor";
  const bio = perfil?.bio || "";
  const bioCurta = bio.length > 90 && !bioAberta ? bio.slice(0, 90).trimEnd() + "…" : bio;

  const escolherArquivo = (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      mostrarToast("Escolha um arquivo de imagem.");
      return;
    }
    setFotoParaCortar(URL.createObjectURL(file));
  };

  const fecharCorte = () => setFotoParaCortar(null);

  // ---------- um dono só para o object URL ----------
  // Ele era revogado no `fecharCorte`, e só ali: sair do Perfil com o
  // modal aberto deixava o blob preso na memória até a aba fechar. Aqui
  // a limpeza acompanha o valor — troca ou desmonte, revoga.
  useEffect(() => {
    if (!fotoParaCortar) return;
    return () => URL.revokeObjectURL(fotoParaCortar);
  }, [fotoParaCortar]);

  const salvarAvatarCortado = async (arquivoCortado) => {
    fecharCorte();
    if (!user) return;
    setEnviando(true);
    try {
      // ---------- a ordem importa, e ela é esta ----------
      // Enviar, gravar no perfil, CONFIRMAR, e só então apagar as
      // anteriores. Antes a faxina vinha no meio do envio: se a gravação
      // do perfil falhasse, a foto anterior já tinha sido apagada e o
      // perfil ficava apontando para um arquivo que não existe mais.
      const { url, caminho } = await avatarService.enviarAvatar(arquivoCortado, user.id);
      try {
        setPerfil(await perfilService.salvarPerfil(user.id, { avatar_url: url }));
      } catch (err) {
        // O perfil não aceitou: some com o arquivo que acabou de subir e
        // deixa a foto anterior no ar, funcionando como estava.
        await avatarService.descartarAvatar(caminho);
        throw err;
      }
      // Daqui para baixo a foto nova já é a do perfil. A faxina é
      // oportunista e não pode derrubar uma troca que deu certo.
      avatarService.limparAvatarsAntigos(user.id, caminho);
      mostrarToast("Foto de perfil atualizada!");
    } catch (err) {
      mostrarToast(err.message || "Não foi possível trocar a foto.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <>
      {/* `perfil-card-hero` não tem estilo próprio no celular: existe só
          para o painel do PC saber qual cartão atravessa as duas colunas
          (é o cabeçalho da pessoa, não um bloco de conteúdo). Uma classe
          explícita em vez de `:nth-child`, que quebraria no dia em que
          alguém trocasse a ordem em Perfil.jsx. */}
      <section className="perfil-card perfil-identidade perfil-card-hero">
        <span className="perfil-handle">Leitor</span>
        <div className="perfil-hero-top">
          {/* ---------- o único avatar que é o próprio botão ----------
              Nos outros dez lugares ele é decoração ao lado de um nome
              escrito, e por isso `aria-hidden`. Aqui ele É a ação
              ("trocar foto"), então ganha nome acessível — e o lápis
              entra como filho, por cima da foto. */}
          <Avatar
            classe="perfil-avatar"
            url={perfil?.avatar_url}
            nome={nome}
            moldura={molduraEmUso(perfil?.moldura, stats, leituras, moldurasCedidas)}
            corMoldura={perfil?.moldura_cor}
            cor={perfil?.cor_destaque}
            aoClicar={() => arquivoRef.current?.click()}
            rotulo="Trocar foto de perfil"
          >
            <span className="perfil-avatar-editar">{enviando ? "…" : <IconLapis />}</span>
          </Avatar>
          <input
            ref={arquivoRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={escolherArquivo}
          />

          <div className="perfil-hero-texto">
            {/* ---------- o selo aqui mostra o que os OUTROS veem ----------
                Ou seja: o valor GUARDADO, e não o `tituloEmUso` do
                Masthead, que recalcula as conquistas a cada desenho.
                A diferença importa desde que o título virou público:
                quem visita não tem como recalcular as estatísticas de
                outra pessoa, então o que chega até ele é o que está no
                banco. Esta tela é a prévia disso, e mentir aqui seria
                mostrar ao dono um perfil que ninguém mais vê.

                Sem título escolhido não sai selo — o "Leitor" padrão
                continua no `.perfil-badge-membro`, logo abaixo, que é
                outra coisa ("Leitor desde 3 mar 2025"). */}
            <h2 className="perfil-hero-nome display">
              <NomeComSelo
                className="empilhado"
                nome={nome}
                titulo={perfil?.titulo || null}
                insignias={insigniasEmUso(perfil?.insignias, stats)}
                status={statusEmUso({
                  statusEmoji: perfil?.status_emoji,
                  statusTexto: perfil?.status_texto,
                  statusExpiraEm: perfil?.status_expira_em,
                })}
              />
            </h2>
            <span className="perfil-badge-membro">
              <span>Leitor</span>
              <span>desde {fmtData(user?.created_at)}</span>
            </span>
          </div>
        </div>

        {bio && (
          <p className="perfil-bio">
            {bioCurta}
            {bio.length > 90 && (
              <button type="button" onClick={() => setBioAberta(!bioAberta)}>
                {bioAberta ? "ler menos" : "ler mais"}
              </button>
            )}
          </p>
        )}

        {/* ---------- o nível fica ENTRE a bio e os números ----------
            Depois da bio porque é número e não texto; antes das quatro
            caixinhas porque é o único deles que se move — as outras
            quatro são fatos parados ("entrou em", "tem N amigos"). */}
        <NivelBarra totais={numeros && numeros.totais} mostrar={perfil?.mostrar_nivel !== false} />

        <div className="perfil-activity mono">
          <div className="perfil-activity-item">
            <span className="perfil-activity-label">Entrou</span>
            <span className="perfil-activity-value">{fmtData(user?.created_at)}</span>
          </div>
          <div className="perfil-activity-item">
            <span className="perfil-activity-label">Última vez online</span>
            <span className="perfil-activity-value">{fmtDataHora(user?.last_sign_in_at)}</span>
          </div>
          <div className="perfil-activity-item">
            <span className="perfil-activity-label">Amigos</span>
            <span className="perfil-activity-value">{amigosCount}</span>
          </div>
          <div className="perfil-activity-item">
            <span className="perfil-activity-label">Obras na estante</span>
            <span className="perfil-activity-value">{obrasCount}</span>
          </div>
        </div>
      </section>
      {fotoParaCortar && (
        <AvatarCropModal src={fotoParaCortar} onCancel={fecharCorte} onSave={salvarAvatarCortado} />
      )}
    </>
  );
}
