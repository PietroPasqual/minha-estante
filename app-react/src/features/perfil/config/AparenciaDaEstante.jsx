import { useState } from "react";
import { useCampos } from "../../../store/useCampos";
import { useObrasAtivas } from "../../../hooks/useObrasAtivas";
import * as perfilService from "../../../services/perfilService";
import { PALETA_PERFIL, classeDeAcento, estiloDeAcento } from "../../../lib/paletaPerfil";
import { LIMITE_DESTAQUES, destaquesVisiveis } from "../../../lib/destaques";
import Capa from "../../../components/Capa";
import NomeComSelo from "../../../components/NomeComSelo";
import Avatar from "../../../components/Avatar";
import { calcularStats } from "../../../lib/conquistas";
import { molduraEmUso } from "../../../lib/molduras";
import { insigniasEmUso } from "../../../lib/insignias";
import SeloDoModulo from "./SeloDoModulo";
import GrupoConfig from "./GrupoConfig";

// ---------- Painel: a sua estante para quem visita ----------
// Um grupo SEPARADO do "Tema", e a separação é o ponto do desenho. O
// tema claro/escuro é local: fica neste aparelho, e continua sendo
// escolha de quem está olhando — inclusive quando quem olha é outra
// pessoa. O que está aqui vai para o banco e aparece para QUALQUER UM
// que abra a sua estante ou o seu perfil.
//
// Misturar os dois no mesmo grupo faria a pessoa achar que escolhe o
// tema dos outros, ou que a cor só vale para ela. São duas ideias
// diferentes de "aparência", e por isso não dividem cerca.
//
// ---------- por que grava na hora ----------
// Mesma escolha dos outros controles desta tela: um botão "Salvar"
// depois de um chip que a pessoa acabou de tocar é pedir confirmação do
// que ela já está olhando. A tela vira primeiro e desfaz se o banco
// recusar — e o toast diz qual dos dois aconteceu.
//
// ---------- e os cartões de identidade moram DENTRO dele ----------
// Moldura, título, insígnias, status e vitrines entram como `children`,
// entre a cor e os destaques. Antes vinham ANTES deste bloco, e a prévia
// — que desenha todos eles — morava no rodapé do painel: a pessoa
// escolhia a moldura sem ver a prévia mudar. Agora a prévia abre a seção
// e fica presa no topo enquanto se rola (`.aparencia-previa` sticky),
// e a cor vem antes da moldura, que a usa como padrão.
export default function AparenciaDaEstante({ children = null, topo = null }) {
  const { user, perfil, setPerfil, mostrarToast, leituras, moldurasCedidas } = useCampos(
    "user",
    "perfil",
    "setPerfil",
    "mostrarToast",
    "leituras",
    "moldurasCedidas"
  );
  const obras = useObrasAtivas();
  const [salvando, setSalvando] = useState(false);
  // Recalculada, como no HeroCard: esta é a tela do DONO, e as obras e
  // leituras dele estão na loja.
  const stats = calcularStats(obras, { leituras });

  const cor = (perfil && perfil.cor_destaque) || null;
  const escolhidos = (perfil && perfil.destaques) || [];
  const favoritas = obras.filter((o) => o.favorite);
  const nome = user?.user_metadata?.display_name || perfil?.username || "Leitor";

  // ---------- gravar: otimista, com volta ----------
  // O `anterior` é tirado ANTES de a tela virar, e é ele que volta
  // quando o banco recusa. Sem isso, "desfazer" seria adivinhar.
  const gravar = async (campos) => {
    if (salvando || !user) return;
    const anterior = perfil;
    setSalvando(true);
    setPerfil({ ...perfil, ...campos });
    try {
      setPerfil(await perfilService.salvarAparencia(user.id, campos));
    } catch (e) {
      setPerfil(anterior);
      // ---------- as colunas podem ainda não existir ----------
      // Quem não rodou o SQL vê o PostgREST recusar com 42703. Dizer
      // "erro ao salvar" mandaria a pessoa procurar defeito onde não há:
      // o que falta é uma migração, e a mensagem diz isso — igual ao
      // TituloCard.
      //
      // E a cor pode ser nova demais para o banco: o CHECK recusa (23514)
      // quem escolheu Preto ou Branco antes de rodar a migração delas.
      const corNova =
        String(e && e.code) === "23514" && /_cor(_destaque)?_valida/.test(String(e && e.message));
      const semColuna =
        String(e && e.code) === "42703" ||
        /cor_destaque|destaques|column/i.test(String(e && e.message));
      mostrarToast(
        corNova
          ? "Esta cor precisa da migração do banco (supabase/cores-preto-e-branco.sql)."
          : semColuna
            ? "A personalização precisa da migração do banco (supabase/aparencia-perfil.sql)."
            : "Não foi possível salvar a aparência."
      );
    } finally {
      setSalvando(false);
    }
  };

  const trocarCor = (id) => gravar({ cor_destaque: cor === id ? null : id });

  const alternarDestaque = (id) => {
    if (escolhidos.includes(id)) {
      gravar({ destaques: escolhidos.filter((x) => x !== id) });
      return;
    }
    if (escolhidos.length >= LIMITE_DESTAQUES) {
      mostrarToast(`A vitrine cabe ${LIMITE_DESTAQUES} obras. Tire uma para pôr outra.`);
      return;
    }
    gravar({ destaques: [...escolhidos, id] });
  };

  // ---------- reordenar com BOTÃO, e não só arrastando ----------
  // Arrastar não existe para quem navega por teclado, nem para quem usa
  // leitor de tela, nem com a mão tremendo num ônibus. Estes dois botões
  // são o caminho principal, não o alternativo — ver as regras de
  // acessibilidade do projeto.
  const mover = (de, para) => {
    if (para < 0 || para >= escolhidos.length) return;
    const nova = [...escolhidos];
    [nova[de], nova[para]] = [nova[para], nova[de]];
    gravar({ destaques: nova });
  };

  const naVitrine = destaquesVisiveis(escolhidos, obras);
  const previa = estiloDeAcento(cor);
  const nomeDaObra = (id) => (obras.find((o) => o.id === id) || {}).name || "obra";

  const nomeDaCor = (PALETA_PERFIL.find((c) => c.id === cor) || {}).nome || "Sem cor";
  const resumoDestaques =
    escolhidos.length === 0
      ? "Nenhuma obra escolhida"
      : `${escolhidos.length} de ${LIMITE_DESTAQUES} obras`;

  return (
    <div className="aparencia-publica">
      <h3 className="config-secao-titulo" id="g-estante-publica">
        Sua estante para quem visita
      </h3>
      {/* ---------- a frase que separa isto do Tema ----------
          Ela responde a pergunta que o grupo levanta e que nada mais na
          tela responde: isto muda o app para MIM ou para os OUTROS? */}
      <p className="label-hint">
        Aparece para quem visitar sua estante e seu perfil. O resto do app continua igual para você.
      </p>

      {/* ---------- a prévia responde "como vai ficar?" ----------
          Sem ela a pessoa escolheria uma cor e teria de sair das
          Configurações, abrir o Perfil e voltar para ver o efeito — três
          telas para conferir um toque. */}
      {/* A prévia repete a ARRUMAÇÃO do perfil de verdade, e não só os
          elementos dele: quem está em cima (avatar, nome, selo), a
          vitrine embaixo. A primeira versão punha as capas à direita com
          `margin-left: auto`, e o resultado eram duas coisas soltas numa
          caixa — com dois destaques escolhidos sobrava metade da largura
          vazia no meio. Prévia que não tem a forma do que prevê não é
          prévia, é inventário. */}
      <div
        className={`aparencia-previa presa ${classeDeAcento(cor)}`}
        style={previa}
        aria-label="Prévia do seu perfil"
        role="group"
      >
        <div className="aparencia-previa-quem">
          {/* A moldura entra na prévia pelo mesmo motivo que a cor:
              prévia que não mostra uma das escolhas manda a pessoa sair
              das Configurações para conferir o que acabou de escolher. */}
          <Avatar
            classe="perfil-avatar-circle perfil-avatar-sm"
            url={perfil?.avatar_url}
            nome={nome}
            moldura={molduraEmUso(perfil?.moldura, stats, leituras, moldurasCedidas)}
            corMoldura={perfil?.moldura_cor}
            cor={cor}
          />
          <NomeComSelo
            className="empilhado"
            nome={nome}
            titulo={perfil?.titulo || null}
            insignias={insigniasEmUso(perfil?.insignias, stats)}
            classeNome="aparencia-previa-nome"
          />
        </div>
        {naVitrine.length > 0 && (
          <span className="aparencia-previa-capas" aria-hidden="true">
            {naVitrine.map((o) => (
              <Capa key={o.id} url={o.cover_url} nome={o.name} />
            ))}
          </span>
        )}
      </div>

      {topo}

      {/* ---------- cor ----------
          Num grupo próprio, e o primeiro: a moldura e a prévia usam
          esta cor como padrão. O rótulo do grupo de botões fica só para
          o leitor de tela — o título do grupo já o diz na tela. */}
      <GrupoConfig titulo="Cor de destaque" resumo={nomeDaCor}>
        <div className="field">
          <span className="rotulo-grupo sr-only" id="g-cor-destaque">
            Cor de destaque
          </span>
          <div className="chips grade-3 chips-cor" role="group" aria-labelledby="g-cor-destaque">
            {PALETA_PERFIL.map((c) => (
              // ---------- cada opção tem NOME, e não só a bolinha ----------
              // Uma fileira de catorze círculos coloridos não diz nada a quem
              // não enxerga cor — e nem a quem enxerga, na hora de contar a
              // outra pessoa qual escolheu. A bolinha é `aria-hidden`; o
              // nome é o botão.
              <button
                key={c.id}
                type="button"
                className={`chip chip-cor ${cor === c.id ? "on" : ""}`}
                aria-pressed={cor === c.id}
                disabled={salvando}
                onClick={() => trocarCor(c.id)}
                style={{ "--acento-claro": c.claro, "--acento-escuro": c.escuro }}
              >
                <span className="chip-bolinha tem-acento" aria-hidden="true" />
                {c.nome}
              </button>
            ))}
            <button
              type="button"
              className={`chip ${!cor ? "on" : ""}`}
              aria-pressed={!cor}
              disabled={salvando}
              onClick={() => gravar({ cor_destaque: null })}
            >
              Sem cor
            </button>
          </div>
        </div>
      </GrupoConfig>

      {children}

      {/* ---------- destaques ---------- */}
      <GrupoConfig titulo="Destaques" resumo={resumoDestaques}>
        <div className="field">
          <span className="rotulo-grupo sr-only" id="g-destaques">
            Destaques
          </span>
          <SeloDoModulo id="destaques" />
          {favoritas.length === 0 ? (
            <p className="label-hint">
              Toque na ★ de qualquer obra da sua estante e ela poderá entrar aqui.
            </p>
          ) : (
            <>
              {escolhidos.length > 0 && (
                <ol className="destaques-escolhidos">
                  {escolhidos.map((id, i) => (
                    <li key={id}>
                      <span className="destaques-nome">{nomeDaObra(id)}</span>
                      <button
                        type="button"
                        className="con-btn"
                        disabled={salvando || i === 0}
                        onClick={() => mover(i, i - 1)}
                        // O nome diz QUAL obra: quatro botões "mover para
                        // cima" na mesma lista não dizem nada em voz alta.
                        aria-label={`Mover ${nomeDaObra(id)} para cima`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="con-btn"
                        disabled={salvando || i === escolhidos.length - 1}
                        onClick={() => mover(i, i + 1)}
                        aria-label={`Mover ${nomeDaObra(id)} para baixo`}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="con-btn"
                        disabled={salvando}
                        onClick={() => alternarDestaque(id)}
                        aria-label={`Tirar ${nomeDaObra(id)} dos destaques`}
                      >
                        ✕
                      </button>
                    </li>
                  ))}
                </ol>
              )}
              <div className="chips" role="group" aria-labelledby="g-destaques">
                {favoritas.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    className={`chip ${escolhidos.includes(o.id) ? "on" : ""}`}
                    aria-pressed={escolhidos.includes(o.id)}
                    disabled={salvando}
                    onClick={() => alternarDestaque(o.id)}
                  >
                    {o.name}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </GrupoConfig>
    </div>
  );
}
