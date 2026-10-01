import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

import { Capa } from "@/componentes/Capa";
import { Sombra } from "@/componentes/Sombra";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { ALVO_PADRAO } from "@/nucleo/meta";
import { resumirSemana, type Resumo } from "@/nucleo/resumo";
import { fmtChap, tipoDe } from "@/nucleo/tipos";
import { ouvirEstante } from "@/recursos/estante/avisos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { recarregarHistoria } from "@/recursos/leituras/contexto";
import { registrar } from "@/seguranca/logger";
import { obterFila } from "@/sync/contexto";

const JANELA_DA_HISTORIA = "1970-01-01T00:00:00.000Z";

// `semana` vazia marca "ainda não carregou". Sem isso a barra apareceria
// com "Faltam 0 dias para virar" no instante entre abrir a tela e ler o
// banco — um número que nunca é verdade.
const VAZIO: Resumo = {
  lidos: 0,
  semana: "",
  diasParaVirar: 0,
  streak: 0,
  hojeLido: false,
};

export default function Pilha() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const [pendentes, setPendentes] = useState(0);
  const [resumo, setResumo] = useState<Resumo>(VAZIO);
  const [naMesa, setNaMesa] = useState<Obra[]>([]);
  const [alvo, setAlvo] = useState(ALVO_PADRAO);

  const carregar = useCallback(async () => {
    if (!userId) return;
    const repo = await obterRepositorio();

    const local = async () => {
      const historia = await repo.leituras.desde(userId, JANELA_DA_HISTORIA);
      setResumo(resumirSemana(historia));
      setNaMesa((await repo.listar(userId, { status: "lendo" })).slice(0, 3));
    };

    await local();

    const fila = await obterFila();
    const d = await fila.diagnostico(userId);
    setPendentes(d.pendentes + d.quarentena);

    // ---------- a recarga melhora o número, e nunca o apaga ----------
    // O que está na tela já veio do aparelho. Se o servidor não responde, o
    // número continua sendo o que a pessoa acabou de fazer — zerar a barra
    // porque a rede caiu seria a mentira mais cara desta tela.
    try {
      const recarga = await recarregarHistoria(userId);
      if (recarga?.alvo) setAlvo(recarga.alvo);
      if (recarga && recarga.absorvidas > 0) await local();
    } catch (erro) {
      registrar.aviso("a história não recarregou; a tela segue com o que é local", erro);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void carregar().catch((erro) => registrar.erro("não foi possível montar a Pilha", erro));
    }, [carregar])
  );

  // A descida grava em segundo plano (ver recursos/estante/avisos.ts): sem
  // ouvir, quem vem da web veria a mesa vazia até sair e voltar à aba.
  useEffect(
    () =>
      ouvirEstante((dono) => {
        if (dono !== userId) return;
        void carregar().catch((erro) => registrar.erro("não foi possível reler a Pilha", erro));
      }),
    [carregar, userId]
  );

  const avancar = async (obra: Obra) => {
    if (!userId) return;
    void Haptics.selectionAsync();
    try {
      const repo = await obterRepositorio();
      await repo.avancar(userId, obra.id);
      await carregar();
    } catch (erro) {
      registrar.erro("não foi possível avançar", erro);
    }
  };

  return (
    <Tela comMarca>
      {pendentes > 0 ? (
        <Pressable
          onPress={() => router.push("/sincronizacao")}
          accessibilityRole="button"
          accessibilityLabel={`${pendentes} alterações ainda não subiram. Abrir diagnóstico.`}
          style={{
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderLeftWidth: 8,
            borderLeftColor: cor.red,
            borderRadius: raio.pequeno,
            backgroundColor: cor.surface,
            padding: espaco.padrao,
            gap: 2,
          }}
        >
          <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 14, color: cor.ink }}>
            {pendentes === 1
              ? "1 alteração ainda não subiu"
              : `${pendentes} alterações ainda não subiram`}
          </Text>
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            Está tudo salvo no aparelho. Toque para ver o que falta.
          </Text>
        </Pressable>
      ) : null}

      {resumo.semana ? <MetaDaSemana resumo={resumo} alvo={alvo} /> : null}

      <TituloDeSecao>Em cima da mesa</TituloDeSecao>
      {naMesa.length === 0 ? (
        <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.muted, lineHeight: 24 }}>
          Nada aberto agora. O que estiver como “Lendo” aparece aqui.
        </Text>
      ) : (
        naMesa.map((obra) => (
          <NaMesa
            key={obra.id}
            obra={obra}
            aoAbrir={() => router.push({ pathname: "/obra/[id]", params: { id: obra.id } })}
            aoAvancar={() => void avancar(obra)}
          />
        ))
      )}
    </Tela>
  );
}

// ---------- a barra diz o quanto, e o texto diz de quanto tempo ----------
// "12 / 30" significa coisas opostas na terça e no domingo. Os dias que
// faltam são a outra metade do número, e sem eles a barra vira enfeite.
function MetaDaSemana({ resumo, alvo }: { resumo: Resumo; alvo: number }) {
  const { cor } = useTema();
  const fracao = alvo > 0 ? Math.min(1, resumo.lidos / alvo) : 0;
  const bateu = resumo.lidos >= alvo;

  return (
    <Sombra>
      <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: espaco.respiro }}>
          <Text
            style={{
              flex: 1,
              fontFamily: familias.corpoExtrabold,
              fontSize: tipografia.rotulo.tamanho,
              letterSpacing: 1.1,
              textTransform: "uppercase",
              color: cor.muted,
            }}
          >
            Meta da semana
          </Text>
          <Text
            style={{
              fontFamily: familias.contador,
              fontSize: 20,
              color: bateu ? cor.green : cor.ink,
            }}
          >
            {fmtChap(resumo.lidos)}
          </Text>
          <Text style={{ fontFamily: familias.contador, fontSize: 13, color: cor.muted }}>
            / {alvo}
          </Text>
        </View>

        <View
          accessible
          accessibilityLabel={`${resumo.lidos} de ${alvo} capítulos nesta semana`}
          style={{
            height: 12,
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.pilula,
            backgroundColor: cor.surface2,
            overflow: "hidden",
          }}
        >
          <View
            style={{
              width: `${fracao * 100}%`,
              height: "100%",
              backgroundColor: bateu ? cor.green : cor.red,
            }}
          />
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
          <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.muted }}>
            {resumo.diasParaVirar === 1
              ? "Último dia da semana"
              : `Faltam ${resumo.diasParaVirar} dias para virar`}
          </Text>
          <Sequencia atual={resumo.streak} hojeLido={resumo.hojeLido} />
        </View>
      </View>
    </Sombra>
  );
}

// A sequência viva mas ainda não regada hoje é o estado que importa: ela
// não some, e o rótulo diz o que falta para não sumir.
function Sequencia({ atual, hojeLido }: { atual: number; hojeLido: boolean }) {
  const { cor } = useTema();
  if (atual === 0) return null;

  const rotulo = atual === 1 ? "1 dia" : `${atual} dias`;

  return (
    <View
      accessible
      accessibilityLabel={
        hojeLido
          ? `Sequência de ${rotulo}, com hoje já lido`
          : `Sequência de ${rotulo}, e hoje ainda não`
      }
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pilula,
        paddingHorizontal: espaco.apertado,
        paddingVertical: 2,
        backgroundColor: hojeLido ? cor.gold : cor.surface2,
      }}
    >
      <Text style={{ fontSize: 12 }}>🔥</Text>
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 12,
          color: hojeLido ? cor.sobreGold : cor.ink,
        }}
      >
        {rotulo}
      </Text>
    </View>
  );
}

function NaMesa({
  obra,
  aoAbrir,
  aoAvancar,
}: {
  obra: Obra;
  aoAbrir: () => void;
  aoAvancar: () => void;
}) {
  const { cor } = useTema();
  const tipo = tipoDe(obra);

  return (
    <Sombra>
      <Pressable
        onPress={aoAbrir}
        accessibilityRole="button"
        accessibilityLabel={`Abrir ${obra.name}`}
        style={{
          flexDirection: "row",
          alignItems: "center",
          padding: espaco.padrao,
          gap: espaco.padrao,
        }}
      >
        <Capa url={obra.coverUrl} nome={obra.name} largura={40} altura={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            numberOfLines={2}
            style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
          >
            {obra.name}
          </Text>
          <Text
            style={{
              fontFamily: familias.contador,
              fontSize: tipografia.meta.tamanho,
              color: cor.muted,
            }}
          >
            {tipo.verbo} · {fmtChap(obra.chapter)} {tipo.unidade}
          </Text>
        </View>
        <Pressable
          onPress={aoAvancar}
          accessibilityRole="button"
          accessibilityLabel={`Avançar um ${tipo.unidadeLonga.toLowerCase()} de ${obra.name}`}
          style={{
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderRadius: raio.pequeno,
            backgroundColor: cor.red,
            paddingHorizontal: espaco.padrao,
            minWidth: 48,
            minHeight: 48,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Text style={{ fontFamily: familias.corpoExtrabold, color: cor.sobreRed }}>+1</Text>
        </Pressable>
      </Pressable>
    </Sombra>
  );
}
