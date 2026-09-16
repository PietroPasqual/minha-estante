import { useState } from "react";
import { useCampos } from "../../../store/useCampos";
import * as perfilService from "../../../services/perfilService";
import { useObrasAtivas } from "../../../hooks/useObrasAtivas";
import { obraEmLeitura, posicaoEmTexto } from "../../../lib/lendoAgora";
import { definirVisibilidade, estaOculto } from "../modulos";

// Quantas obras cabem antes de a fileira virar parede. Não é um teto: é
// o ponto em que ela passa a ser dobrável — mesmo desenho do "No ar".
const LIMITE = 12;

// ---------- O "Lendo agora", em Configurações › Aparência ----------
// Três respostas para UMA pergunta — "o que aparece aqui?" —, e por isso
// um grupo só de chips e não um interruptor mais uma lista:
//
//   Não mostrar  · o bloco some do seu perfil, para você e para quem visita
//   Automática   · o app escolhe (ver lib/lendoAgora.js)
//   <uma obra>   · você escolhe
//
// As duas primeiras moram em colunas diferentes do banco (`ordem_modulos`
// e `lendo_agora`), e essa é justamente a razão de a tela NÃO as separar:
// quem responde não deve precisar saber que são duas.
export default function LendoAgoraCard() {
  const { user, perfil, setPerfil, mostrarToast, leituras } = useCampos(
    "user",
    "perfil",
    "setPerfil",
    "mostrarToast",
    "leituras"
  );
  const obras = useObrasAtivas();
  const [salvando, setSalvando] = useState(false);
  const [tudo, setTudo] = useState(false);

  const escolhida = (perfil && perfil.lendo_agora) || null;
  const oculto = estaOculto(perfil && perfil.ordem_modulos, "lendo-agora");
  const atual = oculto ? "oculto" : escolhida || "auto";

  // As que estão em leitura, e mais a escolhida — mesmo que ela tenha
  // saído de "lendo" depois. Sem essa segunda parte, uma obra pausada
  // deixaria de aparecer na fileira e a tela mostraria "Automática"
  // marcada enquanto o banco guarda outra coisa.
  const emLeitura = obras.filter((o) => o.status === "lendo");
  const lista = emLeitura.some((o) => o.id === escolhida)
    ? emLeitura
    : [...obras.filter((o) => o.id === escolhida), ...emLeitura];
  const mostrar = tudo ? lista : lista.slice(0, LIMITE);
  const resto = lista.length - mostrar.length;

  // O que o módulo vai desenhar com a resposta de agora. É a MESMA
  // função do cartão do perfil, e não uma segunda conta: se as duas
  // divergissem, a prévia mentiria — que é o único jeito de uma prévia
  // ser pior do que nenhuma.
  const previa = obraEmLeitura(obras, leituras, escolhida);

  const gravar = async (campos) => {
    if (salvando || !user) return;
    const anterior = perfil;
    setSalvando(true);
    setPerfil({ ...perfil, ...campos });
    try {
      setPerfil(await perfilService.salvarAparencia(user.id, campos));
    } catch (e) {
      setPerfil(anterior);
      // 42703 é "a coluna não existe" (ninguém rodou o SQL); 23514 é o
      // CHECK recusando — e aqui isso quer dizer um banco que rodou uma
      // versão ANTERIOR do mesmo arquivo, sem a divisa `ocultos` na
      // lista fechada. As duas se resolvem do mesmo jeito, então dizem a
      // mesma frase.
      const codigo = String(e && e.code);
      const semColuna =
        codigo === "42703" ||
        codigo === "23514" ||
        /lendo_agora|ordem_modulos|column/i.test(String(e && e.message));
      mostrarToast(
        semColuna
          ? "O “Lendo agora” precisa da migração do banco (supabase/perfil-fase-2.sql)."
          : "Não foi possível salvar."
      );
    } finally {
      setSalvando(false);
    }
  };

  // ---------- uma gravação só, mesmo mexendo em duas colunas ----------
  // Escolher uma obra estando escondido liga o bloco de volta: ninguém
  // escolhe o que vai aparecer num bloco que não quer ver.
  const responder = (valor) => {
    if (valor === atual) return;
    const ordem = perfil && perfil.ordem_modulos;
    if (valor === "oculto") {
      gravar({ ordem_modulos: definirVisibilidade(ordem, "lendo-agora", false) });
      return;
    }
    const campos = { lendo_agora: valor === "auto" ? null : valor };
    if (oculto) campos.ordem_modulos = definirVisibilidade(ordem, "lendo-agora", true);
    gravar(campos);
  };

  return (
    <div className="field">
      <span className="rotulo-grupo" id="g-lendo-agora">
        Lendo agora
      </span>
      <p className="label-hint">
        Um bloco no seu perfil com a obra que você está no meio: capa, onde você parou e a barra de
        progresso. Quem visita só vê se a sua estante estiver visível para essa pessoa.
      </p>

      <div className="chips" role="group" aria-labelledby="g-lendo-agora">
        <button
          type="button"
          className={`chip ${atual === "oculto" ? "on" : ""}`}
          aria-pressed={atual === "oculto"}
          disabled={salvando}
          onClick={() => responder("oculto")}
        >
          Não mostrar
        </button>
        <button
          type="button"
          className={`chip ${atual === "auto" ? "on" : ""}`}
          aria-pressed={atual === "auto"}
          disabled={salvando}
          onClick={() => responder("auto")}
        >
          Automática
        </button>
        {mostrar.map((o) => (
          <button
            key={o.id}
            type="button"
            className={`chip ${atual === o.id ? "on" : ""}`}
            aria-pressed={atual === o.id}
            disabled={salvando}
            onClick={() => responder(o.id)}
          >
            {o.name}
          </button>
        ))}
      </div>

      {/* Mesmo botão do "No ar", e o `|| tudo` pelo mesmo motivo: aberta
          a lista, `resto` é zero e sem ele não haveria como fechar. */}
      {(resto > 0 || tudo) && (
        <button
          type="button"
          className="btn-more"
          onClick={() => setTudo(!tudo)}
          aria-expanded={tudo}
        >
          {tudo ? "Ver menos" : `Ver mais ${resto} ${resto === 1 ? "obra" : "obras"}`}
        </button>
      )}

      {/* A prévia some junto com o bloco: dizer "vai aparecer X" embaixo
          de "Não mostrar" marcado seria a tela se contradizendo. */}
      {atual !== "oculto" && (
        <p className="label-hint">
          {previa
            ? `Agora aparece: ${previa.name} — ${posicaoEmTexto(previa)}.`
            : "Nada em leitura ainda, então o bloco não aparece no seu perfil."}
        </p>
      )}
    </div>
  );
}
