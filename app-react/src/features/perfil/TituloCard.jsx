import { useMemo, useState } from "react";
import { useStore } from "../../store/useStore";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";
import { calcularStats, CONQUISTAS } from "../../lib/conquistas";
import { titulosDisponiveis, tituloEmUso, TITULO_PADRAO } from "../../lib/titulos";
import * as perfilService from "../../services/perfilService";

// ---------- Escolher o título da conta ----------
// O selo ao lado do nome, no cabeçalho, era a palavra "Leitor" escrita à
// mão. Aqui ele passa a ser escolhido entre as conquistas já
// desbloqueadas — o que faz a medalha aparecer todo dia, e não só na
// tela de estatísticas que quase ninguém abre.
export default function TituloCard() {
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const setPerfil = useStore((s) => s.setPerfil);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const amizades = useStore((s) => s.amizades);
  const grupos = useStore((s) => s.grupos);
  const obras = useObrasAtivas();
  const [salvando, setSalvando] = useState(false);

  const stats = useMemo(
    () =>
      calcularStats(obras, {
        amigos: amizades.filter((a) => a.status === "aceita").length,
        grupos: grupos.length,
      }),
    [obras, amizades, grupos]
  );

  const disponiveis = titulosDisponiveis(stats);
  const atual = tituloEmUso(perfil?.titulo, stats);
  const faltam = CONQUISTAS.length - (disponiveis.length - 1);

  const escolher = async (titulo) => {
    if (salvando || titulo === atual) return;
    setSalvando(true);
    // guarda o padrão como vazio: assim "voltar para Leitor" não fica
    // dependendo de a palavra continuar escrita igual no banco
    const valor = titulo === TITULO_PADRAO ? null : titulo;
    try {
      const novo = await perfilService.salvarTitulo(user.id, valor);
      setPerfil(novo);
      mostrarToast(valor ? `Título alterado para "${valor}".` : "Título de volta ao padrão.");
    } catch (e) {
      // ---------- a coluna pode ainda não existir ----------
      // O `titulo` é novo na tabela `perfis`, e quem não rodou o SQL vê
      // o PostgREST recusar com 42703. Dizer "erro ao salvar" mandaria
      // a pessoa procurar defeito onde não há: o que falta é uma
      // migração, e a mensagem diz isso.
      const semColuna =
        String(e && e.code) === "42703" || /titulo|column/i.test(String(e && e.message));
      mostrarToast(
        semColuna
          ? "Os títulos precisam da migração do banco (supabase/titulo-perfil.sql)."
          : "Não foi possível salvar o título."
      );
    } finally {
      setSalvando(false);
    }
  };

  return (
    <section className="perfil-card">
      <span className="perfil-handle alt">Título</span>
      <p className="titulo-ajuda">
        Aparece ao lado do seu nome, no alto da estante. Cada conquista desbloqueia um.
      </p>

      {/* Era uma grade de botões — um por título desbloqueado. Com poucas
          conquistas ficava bem, mas quem desbloqueou muitas via a lista
          inteira toda vez que só queria trocar o selo: o cartão de
          Título sozinho passou a ocupar mais tela que qualquer outro do
          Perfil. Um <select> mostra só a escolha atual fechado, e a
          lista inteira só quando a pessoa realmente quer trocar — mesmo
          controle (e o mesmo `::picker(select)` estilizado) que o resto
          do app já usa para status e ordenação, então não é nativo cru
          nem um componente novo para manter. */}
      <div className="select-wrap">
        <select
          className="titulo-select"
          aria-label="Título da conta"
          value={atual}
          disabled={salvando}
          onChange={(e) => escolher(e.target.value)}
        >
          {disponiveis.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {/* Dizer quantos faltam é o que transforma a lista curta de hoje
          numa promessa, em vez de parecer que só existem estes. */}
      {faltam > 0 && (
        <p className="titulo-faltam">
          {faltam === 1
            ? "Falta 1 conquista para liberar outro título."
            : `Faltam ${faltam} conquistas para liberar outros títulos.`}
        </p>
      )}
    </section>
  );
}
