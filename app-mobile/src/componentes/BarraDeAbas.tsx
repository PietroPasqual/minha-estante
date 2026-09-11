import * as Haptics from "expo-haptics";
import { Tabs } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconeBusca, IconeLivroFechado, IconePasta, IconePessoas } from "@/componentes/Icones";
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
        const montado = DESTINOS_DA_FASE_1.includes(destino);
        const ativo = estaAtivo(destino);

        if (!montado) {
          return <View key={destino} style={{ flex: 1 }} accessibilityElementsHidden />;
        }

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
                  height: 30,
                  backgroundColor: cor.red,
                  borderWidth: borda.padrao,
                  borderColor: cor.ink,
                  borderRadius: raio.pequeno,
                  marginBottom: espaco.respiro,
                  marginHorizontal: espaco.respiro,
                }}
              />
              <Text
                style={{
                  fontFamily: familias.corpoExtrabold,
                  fontSize: 10,
                  letterSpacing: 0.6,
                  textTransform: "uppercase",
                  textAlign: "center",
                  color: cor.ink,
                }}
              >
                {ROTULOS[destino]}
              </Text>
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
            <Text
              style={{
                fontFamily: familias.corpoExtrabold,
                fontSize: 10,
                letterSpacing: 0.6,
                textTransform: "uppercase",
                color: tinta,
              }}
            >
              {ROTULOS[destino]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
