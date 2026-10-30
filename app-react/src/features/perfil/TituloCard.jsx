import { useMemo, useState } from "react";
import Escolha from "../../components/Escolha";
import { useStore } from "../../store/useStore";
import { useObrasAtivas } from "../../hooks/useObrasAtivas";
import { calcularStats, CONQUISTAS } from "../../lib/conquistas";
import { titulosDisponiveis, tituloEmUso, TITULO_PADRAO } from "../../lib/titulos";
import * as perfilService from "../../services/perfilService";
import BotaoEditar from "./BotaoEditar";

// ---------- Escolher o título da conta ----------
// O selo ao lado do nome, no cabeçalho, era a palavra "Leitor" escrita à
// mão. Aqui ele passa a ser escolhido entre as conquistas já
// desbloqueadas — o que faz a medalha aparecer todo dia, e não só na
// tela de estatísticas que quase ninguém abre.
// ---------- duas casas: Configurações e Perfil ----------
// O editor mora em Configurações › Aparência, junto do resto do que vai
// ao lado do nome (insígnias, status, cor) — antes era o único desses
// que se editava no meio da aba Perfil. No Perfil (`emConfig` falso)
// fica a leitura: o título atual e um "✎ Trocar" que leva ao editor.
export default function TituloCard({ emConfig = false }) {
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const setPerfil = useStore((s) => s.setPerfil);
  const mostrarToast = useStore((s) => s.mostrarToast);
  const amizades = useStore((s) => s.amizades);
  const grupos = useStore((s) => s.grupos);
  const leituras = useStore((s) => s.leituras);
  const obras = useObrasAtivas();
  const [salvando, setSalvando] = useState(false);

  const stats = useMemo(
    () =>
      calcularStats(obras, {
        amigos: amizades.filter((a) => a.status === "aceita").length,
        grupos: grupos.length,
        leituras,
      }),
    [obras, amizades, grupos, leituras]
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

  if (!emConfig) {
    return (
      <section className="perfil-card perfil-identidade">
        <div className="modulo-cabeca-editavel">
          <span className="perfil-handle alt">Título</span>
          <BotaoEditar campo="g-titulo" rotulo="Trocar o título" />
        </div>
        <p className="titulo-atual">{atual}</p>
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

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-titulo">
        Título
      </span>
      <p className="label-hint">
        Aparece ao lado do seu nome, no alto da estante. Cada conquista desbloqueia um.
      </p>

      {/* Era uma grade de botões — um por título desbloqueado. Com poucas
          conquistas ficava bem, mas quem desbloqueou muitas via a lista
          inteira toda vez que só queria trocar o selo: o cartão de
          Título sozinho passou a ocupar mais tela que qualquer outro do
          Perfil.

          Virou `<select>`, e o `<select>` trouxe o problema de volta por
          outro lado: a lista que ele abre é desenhada pelo SISTEMA. O
          `appearance: base-select` deveria resolver isso pelo CSS — o
          app tem essas regras e elas funcionam —, mas é recurso muito
          novo, e onde falta suporte volta o azul do Windows e a folha
          com bolinhas do Android. Fotografado pelo dono nos dois.

          O `<Escolha>` é desenhado pelo app, então é igual em todo
          lugar. O que ele custa está escrito no componente: o teclado do
          `<select>` teve de ser refeito à mão. */}
      <Escolha
        rotulo="Título da conta"
        valor={atual}
        opcoes={disponiveis}
        desabilitado={salvando}
        aoEscolher={escolher}
      />

      {/* Dizer quantos faltam é o que transforma a lista curta de hoje
          numa promessa, em vez de parecer que só existem estes. */}
      {faltam > 0 && (
        <p className="titulo-faltam">
          {faltam === 1
            ? "Falta 1 conquista para liberar outro título."
            : `Faltam ${faltam} conquistas para liberar outros títulos.`}
        </p>
      )}
    </div>
  );
}
