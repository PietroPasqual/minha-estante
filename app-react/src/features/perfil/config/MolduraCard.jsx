import { useState } from "react";
import { useCampos } from "../../../store/useCampos";
import * as perfilService from "../../../services/perfilService";
import { useObrasAtivas } from "../../../hooks/useObrasAtivas";
import { calcularStats } from "../../../lib/conquistas";
import {
  MOLDURAS,
  molduraEmUso,
  molduraLiberada,
  progressoDaMoldura,
  requisitoEmTexto,
} from "../../../lib/molduras";
import { inicialDe } from "../../../lib/helpers";

// ---------- A grade de molduras ----------
// Irmã da paleta de cores, e com uma diferença que é o ponto: a cor está
// aberta desde o primeiro dia; a moldura se GANHA. Por isso esta grade
// mostra as oito, e não só as liberadas.
//
// ---------- por que a trancada aparece ----------
// Esconder o que não se tem faz a grade parecer completa e some com o
// convite: ninguém procura o que não sabe que existe. Ela aparece
// apagada, com o cadeado, o que falta e o quanto falta.
//
// O botão trancado é `disabled`, e não um botão que avisa ao clicar: um
// alvo que aceita o clique e responde "você não pode" gasta o gesto de
// quem já viu o cadeado.
export default function MolduraCard() {
  const { user, perfil, setPerfil, mostrarToast, leituras } = useCampos(
    "user",
    "perfil",
    "setPerfil",
    "mostrarToast",
    "leituras"
  );
  const obras = useObrasAtivas();
  const [salvando, setSalvando] = useState(false);

  const stats = calcularStats(obras, leituras);
  const nome = user?.user_metadata?.display_name || perfil?.username || "Leitor";
  // O que ESTÁ guardado, e o que está VALENDO. Podem divergir: apagar
  // obras derruba "Colecionador" e com ele a Pontilhada, e a escolha
  // continua no banco. É a mesma regra do título — o banco guarda a
  // escolha, o direito é recalculado.
  const guardada = (perfil && perfil.moldura) || null;
  const emUso = molduraEmUso(guardada, stats, leituras);

  // Mesmo desenho de gravação do `AparenciaDaEstante`: otimista, com
  // volta, e a mensagem do 42703 dizendo QUAL migração falta.
  const gravar = async (campos) => {
    if (salvando || !user) return;
    const anterior = perfil;
    setSalvando(true);
    setPerfil({ ...perfil, ...campos });
    try {
      setPerfil(await perfilService.salvarAparencia(user.id, campos));
    } catch (e) {
      setPerfil(anterior);
      const semColuna =
        String(e && e.code) === "42703" || /moldura|column/i.test(String(e && e.message));
      mostrarToast(
        semColuna
          ? "A moldura precisa da migração do banco (supabase/perfil-fase-2.sql)."
          : "Não foi possível salvar a moldura."
      );
    } finally {
      setSalvando(false);
    }
  };

  // Clicar na que já está escolhida DESLIGA. É o mesmo gesto da paleta
  // de cores, e evita um botão "sem moldura" que só existiria para
  // desfazer.
  const escolher = (id) => gravar({ moldura: guardada === id ? null : id });

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-moldura">
        Moldura do avatar
      </span>
      <p className="label-hint">
        Aparece em volta da sua foto, no seu perfil e para quem te vê. Usa a cor que você escolheu.
      </p>

      <div className="molduras-grade" role="group" aria-labelledby="g-moldura">
        {MOLDURAS.map((m) => {
          const liberada = molduraLiberada(m, stats, leituras);
          const escolhida = emUso === m.id;
          const p = liberada ? null : progressoDaMoldura(m, stats, leituras);
          return (
            <button
              key={m.id}
              type="button"
              className={`moldura-opcao ${liberada ? "" : "trancada"}`}
              // ---------- o estado vai no `aria-pressed`, não na cor ----------
              // Quem não distingue a borda mais escura precisa de outro
              // caminho, e este é o que o leitor de tela já anuncia.
              aria-pressed={escolhida}
              disabled={!liberada || salvando}
              onClick={() => escolher(m.id)}
            >
              <span className={`moldura-amostra moldura-${m.id}`} aria-hidden="true">
                {inicialDe(nome)}
              </span>
              <span className="moldura-nome">{m.nome}</span>
              {liberada ? null : (
                <>
                  {/* O cadeado é redundante de propósito: a opacidade
                      sozinha não é informação para quem não a enxerga, e
                      o `disabled` já diz ao leitor de tela. O emoji é
                      para o olho. */}
                  <span className="moldura-requisito">🔒 {requisitoEmTexto(m)}</span>
                  {p ? (
                    <span className="moldura-progresso">
                      {p.atual}/{p.alvo}
                    </span>
                  ) : null}
                </>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
