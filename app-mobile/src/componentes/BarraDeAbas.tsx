import * as Haptics from "expo-haptics";
import { Tabs } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  IconeBusca,
  IconeLivroAberto,
  IconeLivroFechado,
  IconePasta,
  IconePessoas,
} from "@/componentes/Icones";
import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import {
  ALVO_MINIMO,
  DESTINOS_DA_FASE_1,
  borda,
  destinos,
  espaco,
  familias,
  raio,
  type Destino,
} from "@/design/tokens";

const ROTULOS: Record<Destino, string> = {
  pilha: "Pilha",
  estante: "Estante",
  ler: "Ler",
  descobrir: "Descobrir",
  social: "Social",
};

const ROTAS: Record<Destino, string> = {
  pilha: "index",
  estante: "estante",
  ler: "ler",
  descobrir: "descobrir",
  social: "social",
};

const ICONES = {
  pilha: IconePasta,
  estante: IconeLivroFechado,
  descobrir: IconeBusca,
  social: IconePessoas,
} as const;

type PropsDaBarra = Parameters<NonNullable<React.ComponentProps<typeof Tabs>["tabBar"]>>[0];

// ---------- o rótulo cabe numa linha (Passo 16a, ADR 0056) ----------
// No primeiro APK, "DESCOBRIR" quebrou em "DESCOBRI / R". O rótulo da aba
// é moldura, como na barra de abas do iOS: cresce com o texto do sistema
// até o teto dos símbolos, e não quebra.
function Rotulo({ texto, cor }: { texto: string; cor: string }) {
  return (
    <Text
      numberOfLines={1}
      maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
      style={{
        fontFamily: familias.corpoExtrabold,
        fontSize: 11,
        letterSpacing: 0.6,
        textTransform: "uppercase",
        textAlign: "center",
        color: cor,
      }}
    >
      {texto}
    </Text>
  );
}

export function BarraDeAbas({ state, navigation }: PropsDaBarra) {
  const { cor } = useTema();
  const inserções = useSafeAreaInsets();

  const irPara = (destino: Destino) => {
    const rota = ROTAS[destino];
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate(rota);
  };

  const estaAtivo = (destino: Destino) => state.routes[state.index]?.name === ROTAS[destino];

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-end",
        borderTopWidth: borda.padrao,
        borderTopColor: cor.ink,
        backgroundColor: cor.surface,
        paddingTop: espaco.apertado,
        paddingBottom: Math.max(inserções.bottom, espaco.apertado),
        paddingHorizontal: espaco.respiro,
      }}
    >
      {destinos.map((destino) => {
        const ativo = estaAtivo(destino);

        // Um destino fora desta fase não ocupa lugar: a vaga vazia da
        // Social espremia as outras quatro em 4/5 da largura.
        if (!DESTINOS_DA_FASE_1.includes(destino)) return null;

        if (destino === "ler") {
          return (
            <Pressable
              key={destino}
              onPress={() => irPara(destino)}
              accessibilityRole="button"
              accessibilityLabel="Ler"
              accessibilityState={{ selected: ativo }}
              style={{ flex: 1, alignItems: "stretch", marginTop: -espaco.padrao }}
            >
              <View
                style={{
                  height: 34,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: cor.red,
                  borderWidth: borda.padrao,
                  borderColor: cor.ink,
                  borderRadius: raio.pequeno,
                  marginBottom: espaco.respiro,
                  marginHorizontal: espaco.apertado,
                }}
              >
                <IconeLivroAberto tamanho={20} cor={cor.sobreRed} />
              </View>
              <Rotulo texto={ROTULOS[destino]} cor={cor.ink} />
            </Pressable>
          );
        }

        const Icone = ICONES[destino];
        const tinta = ativo ? cor.ink : cor.muted;

        return (
          <Pressable
            key={destino}
            onPress={() => irPara(destino)}
            accessibilityRole="button"
            accessibilityLabel={ROTULOS[destino]}
            accessibilityState={{ selected: ativo }}
            style={{
              flex: 1,
              alignItems: "center",
              gap: espaco.respiro,
              minHeight: ALVO_MINIMO.android,
              justifyContent: "flex-end",
            }}
          >
            <Icone tamanho={20} cor={tinta} />
            <Rotulo texto={ROTULOS[destino]} cor={tinta} />
          </Pressable>
        );
      })}
    </View>
  );
}
