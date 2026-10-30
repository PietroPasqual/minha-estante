import { useEffect, useState } from "react";
import { useCampos } from "../../../store/useCampos";
import * as perfilService from "../../../services/perfilService";
import * as colecaoService from "../../../services/colecaoService";
import { useObrasAtivas } from "../../../hooks/useObrasAtivas";
import { definirVisibilidade, estaOculto } from "../modulos";
import Escolha from "../../../components/Escolha";
import { rotulosUnicos } from "../../../lib/rotulos";
import SeloDoModulo from "./SeloDoModulo";

// ---------- As três vitrines, em Configurações › Aparência ----------
// Um cartão só para as três porque elas respondem a mesma pergunta — "o
// que o seu perfil mostra além do acervo?" — e porque três cartões
// separados por régua fariam este painel virar um rolo.
//
// Cada grupo grava numa coluna diferente, e o "Não mostrar" de todos
// grava na MESMA (`ordem_modulos`, pela divisa `ocultos` da Etapa 5).
//
// ---------- por que `Escolha` e não uma fileira de chips ----------
// Porque a primeira versão era uma fileira, e numa estante de verdade
// ela virou uma parede de botões que empurrou o resto do painel para
// baixo da dobra. O `Escolha` é o controle fechado da casa: mostra a
// resposta de agora e abre a lista só quando alguém pede.
//
// A maratona continua sendo um chip, e é de propósito: ela não escolhe
// entre muitos, ela liga e desliga. Um controle de lista com duas
// opções seria um clique a mais para dizer sim ou não.
export default function VitrinesCard() {
  const { user, perfil, setPerfil, mostrarToast } = useCampos(
    "user",
    "perfil",
    "setPerfil",
    "mostrarToast"
  );
  const obras = useObrasAtivas();
  const [salvando, setSalvando] = useState(false);
  const [listas, setListas] = useState(null);

  // As pastas publicadas por LINK, que são as únicas que a vitrine
  // consegue mostrar: quem lê é a `colecao_publica`, e ela só responde
  // para essas. Oferecer uma pasta "só no perfil" aqui seria oferecer
  // uma escolha que o gatilho do banco recusa.
  useEffect(() => {
    if (!user) return;
    let vivo = true;
    colecaoService
      .listarColecoes(user.id)
      .then((cs) => vivo && setListas((cs || []).filter((c) => c.visibilidade === "link")))
      .catch(() => vivo && setListas([]));
    return () => {
      vivo = false;
    };
  }, [user]);

  const gravar = async (campos) => {
    if (salvando || !user) return;
    const anterior = perfil;
    setSalvando(true);
    setPerfil({ ...perfil, ...campos });
    try {
      setPerfil(await perfilService.salvarAparencia(user.id, campos));
    } catch (e) {
      setPerfil(anterior);
      // Os três códigos que querem dizer "falta migração": coluna que
      // não existe, CHECK recusando (banco numa versão anterior do mesmo
      // arquivo) e o gatilho de posse, que levanta com `check_violation`.
      const codigo = String(e && e.code);
      const migracao =
        codigo === "42703" ||
        codigo === "23514" ||
        /obra_da_vez|lista_destaque|ordem_modulos|column/i.test(String(e && e.message));
      mostrarToast(
        migracao
          ? "As vitrines precisam da migração do banco (supabase/perfil-fase-2.sql)."
          : "Não foi possível salvar."
      );
    } finally {
      setSalvando(false);
    }
  };

  // Ligar de volta e escolher são o mesmo gesto, como no "Lendo agora":
  // ninguém escolhe o que aparece num bloco que não quer ver.
  const mostrarModulo = (id, campos = {}) => {
    const ordem = perfil && perfil.ordem_modulos;
    if (estaOculto(ordem, id)) campos.ordem_modulos = definirVisibilidade(ordem, id, true);
    gravar(campos);
  };

  const esconder = (id) =>
    gravar({ ordem_modulos: definirVisibilidade(perfil && perfil.ordem_modulos, id, false) });

  // ---------- obra da vez ----------
  const aVez = (perfil && perfil.obra_da_vez) || null;
  const vezOculta = estaOculto(perfil && perfil.ordem_modulos, "obra-da-vez");
  // A estante INTEIRA, em ordem alfabética. A vitrine de destaques
  // oferece só as favoritas, e a razão daquela regra era a parede de
  // botões — que o `Escolha` resolve. Aqui a escolha é de UMA obra, e
  // obrigar a favoritar antes seria um passo que ninguém pediu.
  const ativas = [...obras].sort((a, b) =>
    String(a.name || "").localeCompare(String(b.name || ""), "pt-BR")
  );
  const vezValores = ["oculto", "nenhuma", ...ativas.map((o) => o.id)];
  const vezRotulos = rotulosUnicos(["Não mostrar", "Nenhuma", ...ativas.map((o) => o.name)]);
  const vezAtual = vezOculta ? "oculto" : aVez || "nenhuma";

  // ---------- maratona ----------
  const maratonaOculta = estaOculto(perfil && perfil.ordem_modulos, "maratona");

  // ---------- lista em destaque ----------
  const emDestaque = (perfil && perfil.lista_destaque) || null;
  const listaOculta = estaOculto(perfil && perfil.ordem_modulos, "lista-destaque");
  const listaValores = ["oculto", "nenhuma", ...(listas || []).map((c) => c.share_id)];
  const listaRotulos = rotulosUnicos([
    "Não mostrar",
    "Nenhuma",
    ...(listas || []).map((c) => c.nome),
  ]);
  const listaAtual = listaOculta ? "oculto" : emDestaque || "nenhuma";

  // Uma resposta só para os dois grupos que escolhem entre muitos:
  // "oculto" esconde, "nenhuma" limpa a coluna, e qualquer outra grava o
  // id — ligando o bloco de volta, se estava desligado.
  const responder = (id, coluna, valor) => {
    if (valor === "oculto") {
      esconder(id);
      return;
    }
    mostrarModulo(id, { [coluna]: valor === "nenhuma" ? null : valor });
  };

  return (
    <>
      <div className="field">
        <span className="rotulo-grupo" id="g-obra-da-vez">
          Obra da vez
        </span>
        <SeloDoModulo id="obra-da-vez" />
        <p className="label-hint">
          Uma obra em destaque no alto do seu perfil: capa grande, sua nota e um trecho da sua
          resenha. A resenha só aparece para você — quem visita vê a capa e a nota.
        </p>
        {ativas.length === 0 ? (
          <p className="label-hint">Sua estante ainda está vazia.</p>
        ) : (
          <Escolha
            rotulo="Qual obra fica em destaque"
            valor={vezRotulos[Math.max(0, vezValores.indexOf(vezAtual))]}
            opcoes={vezRotulos}
            desabilitado={salvando}
            aoEscolher={(r) =>
              responder("obra-da-vez", "obra_da_vez", vezValores[vezRotulos.indexOf(r)])
            }
          />
        )}
      </div>

      <div className="field">
        <span className="rotulo-grupo" id="g-maratona">
          Maior maratona
        </span>
        <SeloDoModulo id="maratona" />
        <p className="label-hint">
          O dia em que você mais leu, com o número e as obras daquele dia. Quem visita vê o dia e o
          número; quais obras foram, só você.
        </p>
        <div className="chips" role="group" aria-labelledby="g-maratona">
          <button
            type="button"
            className={`chip ${!maratonaOculta ? "on" : ""}`}
            aria-pressed={!maratonaOculta}
            disabled={salvando}
            onClick={() => (maratonaOculta ? mostrarModulo("maratona") : esconder("maratona"))}
          >
            Mostrar no perfil
          </button>
        </div>
      </div>

      <div className="field">
        <span className="rotulo-grupo" id="g-lista-destaque">
          Lista em destaque
        </span>
        <SeloDoModulo id="lista-destaque" />
        <p className="label-hint">
          Uma das suas pastas publicadas por link, com as capas e o caminho para a lista inteira.
        </p>
        {listas && listas.length === 0 ? (
          <p className="label-hint">
            Você ainda não publicou nenhuma pasta por link. Isso se faz na estante, abrindo a pasta
            e tocando em Publicar.
          </p>
        ) : (
          <Escolha
            rotulo="Qual lista fica em destaque"
            valor={listaRotulos[Math.max(0, listaValores.indexOf(listaAtual))]}
            opcoes={listaRotulos}
            desabilitado={salvando}
            aoEscolher={(r) =>
              responder("lista-destaque", "lista_destaque", listaValores[listaRotulos.indexOf(r)])
            }
          />
        )}
      </div>
    </>
  );
}
