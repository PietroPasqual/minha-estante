import { useState } from "react";
import { useCampos } from "../../store/useCampos";
import { useStore } from "../../store/useStore";
import { IconLapis } from "../../components/Icons";
import { useTrocarFoto } from "./useTrocarFoto";
import NomeComSelo from "../../components/NomeComSelo";
import Avatar from "../../components/Avatar";
import { molduraEmUso } from "../../lib/molduras";
import { calcularStats } from "../../lib/conquistas";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";
import { insigniasEmUso } from "../../lib/insignias";
import { statusEmUso } from "../../lib/status";
import NivelBarra from "./NivelBarra";
import { enderecoDoPerfil } from "../../lib/perfilPorEndereco";
import { compartilhar } from "../../lib/navegador";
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
  const { user, perfil, leituras, moldurasCedidas } = useCampos(
    "user",
    "perfil",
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
  // desenho. Apagar obras derruba "Colecionador" e com ele a Grade
  // — e o dono vê isso acontecer, ao contrário de quem o visita.
  const obrasDaLoja = useObrasAtivas();
  const stats = calcularStats(obrasDaLoja, { leituras });
  // o caminho da troca (escolher, cortar, enviar) é o mesmo do painel
  // "Sua conta" — ver useTrocarFoto
  const foto = useTrocarFoto();
  const [bioAberta, setBioAberta] = useState(false);

  const nome = user?.user_metadata?.display_name || perfil?.username || "Leitor";
  const bio = perfil?.bio || "";
  const abrirConfigEm = useStore((s) => s.abrirConfigEm);
  const mostrarToast = useStore((s) => s.mostrarToast);
  // ---------- estanty.com.br/<nick> ----------
  // O link curto do perfil (ver lib/perfilPorEndereco.js). Sem @nick, ou
  // com um @nick reservado, não há link — e o botão não aparece.
  const linkDoPerfil = enderecoDoPerfil(perfil?.username);
  const compartilharPerfil = async () => {
    const r = await compartilhar({
      titulo: "Estanty",
      texto: "Meu perfil no Estanty",
      url: linkDoPerfil,
    });
    if (r === "compartilhado" || r === "cancelado") return;
    mostrarToast(
      r === "copiado" ? "Link do perfil copiado!" : `Não consegui copiar. O link é ${linkDoPerfil}`
    );
  };
  const temStatus = !!statusEmUso({
    statusEmoji: perfil?.status_emoji,
    statusTexto: perfil?.status_texto,
    statusExpiraEm: perfil?.status_expira_em,
  });
  const bioCurta = bio.length > 90 && !bioAberta ? bio.slice(0, 90).trimEnd() + "…" : bio;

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
              ("trocar foto"), então ganha nome acessível.

              ---------- e sem o lápis ----------
              O lápis ficava por cima da moldura, num canto dela — o dono
              pediu a foto limpa: tocar nela continua trocando, e o lápis
              mora em Configurações → Sua conta, junto da foto sem
              moldura. Aqui só aparece o "…" enquanto a foto sobe, para o
              toque não parecer perdido. */}
          <Avatar
            classe="perfil-avatar"
            url={perfil?.avatar_url}
            nome={nome}
            moldura={molduraEmUso(perfil?.moldura, stats, leituras, moldurasCedidas)}
            corMoldura={perfil?.moldura_cor}
            cor={perfil?.cor_destaque}
            animarMoldura
            aoClicar={foto.abrir}
            rotulo="Trocar foto de perfil"
          >
            {foto.enviando && (
              <span className="perfil-avatar-editar" aria-hidden="true">
                …
              </span>
            )}
          </Avatar>
          {foto.campo}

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
                nick={perfil?.username || null}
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
            {/* ---------- a um toque do que se troca toda semana ----------
                O status de "4 horas" só é usado se estiver perto; e
                "Editar perfil" é a porta que a aba Perfil não tinha —
                o resto da edição mora em Configurações. */}
            <div className="perfil-hero-acoes">
              <button
                type="button"
                className="link-btn"
                onClick={() => abrirConfigEm("aparencia", "g-status")}
              >
                {temStatus ? "Trocar status" : "+ Status"}
              </button>
              <button type="button" className="link-btn" onClick={() => abrirConfigEm("conta")}>
                <IconLapis aria-hidden="true" /> Editar perfil
              </button>
              {linkDoPerfil && (
                <button type="button" className="link-btn" onClick={compartilharPerfil}>
                  Compartilhar perfil
                </button>
              )}
            </div>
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
      {foto.corte}
    </>
  );
}
