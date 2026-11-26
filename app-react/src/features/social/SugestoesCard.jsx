import { useEffect, useState } from "react";
import { useStore } from "../../store/useStore";
import * as social from "../../services/socialService";
import * as perfilService from "../../services/perfilService";
import { visibilidadeDe, estanteVisivelDe } from "../../lib/relacao";
import NomeComSelo from "../../components/NomeComSelo";
import { classeDeAcento, estiloDeAcento } from "../../lib/paletaPerfil";
import "./social.css";
import Avatar from "../../components/Avatar";
import { insigniasGuardadas } from "../../lib/insignias";

// ---------- Gente com gosto parecido ----------
// Até aqui, o único jeito de achar alguém no app era digitar o @nick de
// quem você já conhece. Este cartão é a primeira porta que não exige
// saber o nome de antemão.
//
// ---------- o que ele NÃO decide ----------
// Quem pode aparecer, quantas obras em comum bastam, quem fica de fora
// — nada disso está neste arquivo. Está todo dentro da
// `sugestoes_de_perfil` (supabase/sugestoes-de-perfil.sql), porque a
// chave anon está no bundle e qualquer pessoa chama a função direto.
// O que este componente faz é desenhar o que veio.
export default function SugestoesCard() {
  const seguindo = useStore((s) => s.seguindo);
  const alternarSeguir = useStore((s) => s.alternarSeguir);
  const abrirMiniPerfil = useStore((s) => s.abrirMiniPerfil);
  const nomes = useStore((s) => s.nomes);
  const garantirPerfisDe = useStore((s) => s.garantirPerfisDe);
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const setPerfil = useStore((s) => s.setPerfil);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const [abrindo, setAbrindo] = useState(false);

  // ---------- o convite para aparecer ----------
  // A função só sugere quem tem perfil E estante em "Qualquer pessoa"
  // (supabase/bloqueio.sql) — e o padrão de quase todo mundo é "amigos".
  // Medido no item 12.1 do PENDENTE: havia duplas com obras em comum, e
  // nenhum perfil elegível, porque ninguém ia às Configurações mexer em
  // dois controles. Quem está fechado vê aqui o que isso custa e abre os
  // dois com um toque — dizendo exatamente o que muda.
  const fechado =
    !!perfil && (visibilidadeDe(perfil) !== "publico" || estanteVisivelDe(perfil) !== "publico");
  const abrir = async () => {
    setAbrindo(true);
    const antes = perfil;
    setPerfil({ ...perfil, visibilidade: "publico", estante_visivel: "publico" });
    try {
      setPerfil(
        await perfilService.salvarPerfil(user.id, {
          visibilidade: "publico",
          estante_visivel: "publico",
        })
      );
      mostrarToast("Pronto: seu perfil e sua estante agora aparecem nas sugestões.");
    } catch (e) {
      setPerfil(antes);
      mostrarToast("Não foi possível salvar a preferência.");
    } finally {
      setAbrindo(false);
    }
  };
  const convite = fechado && (
    <div className="sugestao-convite">
      {/* ---------- uma frase à vista, o resto a um toque ----------
          Eram quatro linhas de texto cinza ANTES de qualquer ação, e a
          pessoa que abria Amigos sem nenhum amigo chegava ao campo do
          @nick depois de ler um parágrafo. A frase que fica à vista é a
          que a pessoa PRECISA para decidir o toque: o que passa a ser
          visto, e por quem. O que só acalma (as anotações continuam
          privadas, dá para desfazer) vai atrás do "Mais". */}
      <p className="label-hint">
        Para aparecer aqui, seu perfil e sua estante ficam em “Qualquer pessoa”: qualquer pessoa
        logada passa a ver os dois.
      </p>
      <details className="detalhe">
        <summary>Mais</summary>
        <p className="label-hint">
          Das anotações, só as que você marcou como públicas. Dá para voltar atrás em Perfil ›
          Configurações › Privacidade, e você sai da lista na hora.
        </p>
      </details>
      <button type="button" className="con-btn" onClick={abrir} disabled={abrindo}>
        Aparecer nas sugestões
      </button>
    </div>
  );

  // `null` é "ainda não perguntei". O cartão só existe com resposta E
  // com gente dentro — ver o comentário do `if` mais abaixo.
  const [gente, setGente] = useState(null);

  useEffect(() => {
    let vivo = true;
    social.sugestoesDePerfil().then((g) => vivo && setGente(g));
    return () => {
      vivo = false;
    };
  }, []);

  // ---------- o selo não vem da função, vem do perfil ----------
  // A `sugestoes_de_perfil` devolve nome e avatar, e é melhor que
  // continue assim — ver o porquê em `garantirPerfisDe`. Uma consulta
  // para os dez, e enquanto ela não volta o cartão desenha sem selo,
  // que é o mesmo que ele desenha para quem não escolheu título.
  useEffect(() => {
    if (gente && gente.length) garantirPerfisDe(gente.map((p) => p.user_id));
  }, [gente, garantirPerfisDe]);

  // ---------- cartão vazio some, e não explica ----------
  // Enquanto o catálogo estiver vazio (`obras.midia_id` nulo em quase
  // tudo, até alguém rodar o catalogo-retroativo.sql) a função devolve
  // nada. Um cartão dizendo "ainda não temos sugestões porque o
  // catálogo está incompleto" seria explicar, para quem usa, uma
  // pendência que é nossa.
  if (!gente || gente.length === 0)
    return convite ? (
      <section className="sugestoes-card">
        <p className="con-sec">Gente com gosto parecido</p>
        {convite}
      </section>
    ) : null;

  return (
    <section className="sugestoes-card">
      <p className="con-sec">Gente com gosto parecido</p>
      {convite}

      {gente.map((p) => {
        const nome = p.display_name || "Leitor";
        const exemplos = (p.exemplos || []).filter(Boolean);
        const jaSigo = seguindo instanceof Set && seguindo.has(p.user_id);
        const info = nomes[p.user_id] || {};
        const cor = info.cor || null;

        return (
          <div
            className={`sugestao-item ${classeDeAcento(cor)}`}
            style={estiloDeAcento(cor)}
            key={p.user_id}
          >
            <button
              type="button"
              className="sugestao-quem"
              // Mini-perfil, e não o perfil inteiro (Etapa 9): a
              // pergunta de quem olha uma sugestão é "quem é essa
              // pessoa?", e ela tem de caber sem sair da lista — senão
              // conferir três sugestões custa três viagens.
              onClick={(e) => abrirMiniPerfil(p.user_id, nome, e.currentTarget)}
            >
              <Avatar
                classe="sugestao-avatar"
                url={p.avatar_url}
                nome={nome}
                moldura={info.moldura}
                corMoldura={info.molduraCor}
                cor={cor}
              />
              <span className="sugestao-texto">
                <NomeComSelo
                  nome={nome}
                  titulo={info.titulo || null}
                  insignias={insigniasGuardadas(info.insignias)}
                  classeNome="sugestao-nome"
                />
                {/* O número é o que a função contou, e a frase diz
                    exatamente isso. "Talvez você conheça" seria um
                    palpite que ninguém fez. */}
                <span className="label-hint">
                  {p.em_comum} {p.em_comum === 1 ? "obra" : "obras"} em comum
                  {exemplos.length > 0 && ` · ${exemplos.join(", ")}`}
                </span>
              </span>
            </button>

            {/* ---------- Seguir, e não "adicionar amigo" ----------
                Amizade é mútua e depende de aceite; sugestão de
                estranho não é lugar de mandar convite. Seguir é
                unilateral, não notifica ninguém e dá só o feed e o
                perfil — ver a tabela em lib/relacao.js. */}
            <button
              type="button"
              className={`con-btn ${jaSigo ? "on" : ""}`}
              onClick={() => alternarSeguir(p.user_id)}
              aria-pressed={jaSigo}
            >
              {jaSigo ? "Seguindo" : "Seguir"}
            </button>
          </div>
        );
      })}
    </section>
  );
}
