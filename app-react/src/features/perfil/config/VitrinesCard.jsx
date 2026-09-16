import { useEffect, useState } from "react";
import { useCampos } from "../../../store/useCampos";
import * as perfilService from "../../../services/perfilService";
import * as colecaoService from "../../../services/colecaoService";
import { useObrasAtivas } from "../../../hooks/useObrasAtivas";
import { definirVisibilidade, estaOculto } from "../modulos";

// ---------- As três vitrines, em Configurações › Aparência ----------
// Um cartão só para as três porque elas respondem a mesma pergunta — "o
// que o seu perfil mostra além do acervo?" — e porque três cartões
// separados por régua fariam este painel virar um rolo.
//
// Cada grupo grava numa coluna diferente, e o "Não mostrar" de todos
// grava na MESMA (`ordem_modulos`, pela divisa `ocultos` da Etapa 5).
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
  // A MESMA regra da vitrine de destaques, e pelo mesmo motivo: a lista
  // inteira viraria uma parede de quinhentos botões. A ★ é o filtro que
  // o app já ensina.
  const favoritas = obras.filter((o) => o.favorite);
  const opcoes = favoritas.some((o) => o.id === aVez)
    ? favoritas
    : [...obras.filter((o) => o.id === aVez), ...favoritas];

  // ---------- maratona ----------
  const maratonaOculta = estaOculto(perfil && perfil.ordem_modulos, "maratona");

  // ---------- lista em destaque ----------
  const emDestaque = (perfil && perfil.lista_destaque) || null;
  const listaOculta = estaOculto(perfil && perfil.ordem_modulos, "lista-destaque");

  return (
    <>
      <div className="field">
        <span className="rotulo-grupo" id="g-obra-da-vez">
          Obra da vez
        </span>
        <p className="label-hint">
          Uma obra em destaque no alto do seu perfil: capa grande, sua nota e um trecho da sua
          resenha. A resenha só aparece para você — quem visita vê a capa e a nota.
        </p>
        {opcoes.length === 0 ? (
          <p className="label-hint">
            Toque na ★ de qualquer obra da sua estante e ela poderá entrar aqui.
          </p>
        ) : (
          <div className="chips" role="group" aria-labelledby="g-obra-da-vez">
            <button
              type="button"
              className={`chip ${vezOculta ? "on" : ""}`}
              aria-pressed={vezOculta}
              disabled={salvando}
              onClick={() => (vezOculta ? mostrarModulo("obra-da-vez") : esconder("obra-da-vez"))}
            >
              Não mostrar
            </button>
            {opcoes.map((o) => {
              const escolhida = !vezOculta && aVez === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  className={`chip ${escolhida ? "on" : ""}`}
                  aria-pressed={escolhida}
                  disabled={salvando}
                  // Tocar na que já está escolhida DESescolhe: sem isso
                  // não haveria como voltar a não ter obra da vez sem
                  // esconder o bloco inteiro, que é outra coisa.
                  onClick={() =>
                    mostrarModulo("obra-da-vez", { obra_da_vez: escolhida ? null : o.id })
                  }
                >
                  {o.name}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="field">
        <span className="rotulo-grupo" id="g-maratona">
          Maior maratona
        </span>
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
        <p className="label-hint">
          Uma das suas pastas publicadas por link, com as capas e o caminho para a lista inteira.
        </p>
        {listas && listas.length === 0 ? (
          <p className="label-hint">
            Você ainda não publicou nenhuma pasta por link. Isso se faz na estante, abrindo a pasta
            e tocando em Publicar.
          </p>
        ) : (
          <div className="chips" role="group" aria-labelledby="g-lista-destaque">
            <button
              type="button"
              className={`chip ${listaOculta ? "on" : ""}`}
              aria-pressed={listaOculta}
              disabled={salvando}
              onClick={() =>
                listaOculta ? mostrarModulo("lista-destaque") : esconder("lista-destaque")
              }
            >
              Não mostrar
            </button>
            {(listas || []).map((c) => {
              const escolhida = !listaOculta && emDestaque === c.share_id;
              return (
                <button
                  key={c.share_id}
                  type="button"
                  className={`chip ${escolhida ? "on" : ""}`}
                  aria-pressed={escolhida}
                  disabled={salvando}
                  onClick={() =>
                    mostrarModulo("lista-destaque", {
                      lista_destaque: escolhida ? null : c.share_id,
                    })
                  }
                >
                  {c.nome}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
