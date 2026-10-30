import { useState } from "react";
import { useCampos } from "../../../store/useCampos";
import * as perfilService from "../../../services/perfilService";
import { useObrasAtivas } from "../../../hooks/useObrasAtivas";
import { obraEmLeitura, posicaoEmTexto } from "../../../lib/lendoAgora";
import { definirVisibilidade, estaOculto } from "../modulos";
import Escolha from "../../../components/Escolha";
import { rotulosUnicos } from "../../../lib/rotulos";
import SeloDoModulo from "./SeloDoModulo";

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
//
// ---------- eram chips, e viraram uma parede ----------
// Uma fileira de botões funciona para cinco respostas. Numa estante de
// 58 obras ela virou uma parede que empurrou o resto do painel para
// baixo da dobra — o dono fotografou. O `Escolha` é o controle fechado
// da casa (o mesmo do Título): mostra a resposta de agora e abre a lista
// só quando alguém pede, com teclado e rolagem próprios.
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

  const escolhida = (perfil && perfil.lendo_agora) || null;
  const oculto = estaOculto(perfil && perfil.ordem_modulos, "lendo-agora");
  const atual = oculto ? "oculto" : escolhida || "auto";

  // As que estão em leitura, e mais a escolhida — mesmo que ela tenha
  // saído de "lendo" depois. Sem essa segunda parte, uma obra pausada
  // deixaria de aparecer na fileira e a tela mostraria "Automática"
  // marcada enquanto o banco guarda outra coisa.
  // Tudo o que está em leitura, mais a escolhida — mesmo que ela tenha
  // saído de "lendo" depois. Sem essa segunda parte, uma obra pausada
  // deixaria de aparecer na lista e a tela mostraria "Automática"
  // enquanto o banco guarda outra coisa.
  //
  // Sem teto e sem "ver mais": a lista do `Escolha` rola sozinha (46vh),
  // então cortar em doze só esconderia a décima terceira.
  const emLeitura = obras.filter((o) => o.status === "lendo");
  const lista = emLeitura.some((o) => o.id === escolhida)
    ? emLeitura
    : [...obras.filter((o) => o.id === escolhida), ...emLeitura];

  // Duas listas paralelas: o `Escolha` fala por texto, e é aqui que o
  // texto vira de volta a resposta.
  const valores = ["oculto", "auto", ...lista.map((o) => o.id)];
  const rotulos = rotulosUnicos(["Não mostrar", "Automática", ...lista.map((o) => o.name)]);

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
      <SeloDoModulo id="lendo-agora" />
      <p className="label-hint">
        Um bloco no seu perfil com a obra que você está no meio: capa, onde você parou e a barra de
        progresso. Quem visita só vê se a sua estante estiver visível para essa pessoa.
      </p>

      <Escolha
        rotulo="O que aparece no Lendo agora"
        valor={rotulos[Math.max(0, valores.indexOf(atual))]}
        opcoes={rotulos}
        desabilitado={salvando}
        aoEscolher={(r) => responder(valores[rotulos.indexOf(r)])}
      />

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
