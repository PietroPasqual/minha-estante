import * as Haptics from "expo-haptics";
import { useCallback, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { useMovimentoReduzido } from "@/design/acessibilidade";
import { espaco, familias, raio } from "@/design/tokens";
import {
  ARRANQUE_DO_DESLIZE,
  deslocamento,
  ladoAoSoltar,
  ladoDe,
  limiarDo,
  type Lado,
} from "@/nucleo/deslize";

export type AcaoDoDeslize = {
  // o que aparece atrás do cartão, e diz o que vai acontecer ao soltar
  rotulo: string;
  fundo: string;
  tinta: string;
  aoSoltar: () => void;
};

// ---------- o cartão que desliza (Passo 16w, ADR 0072) ----------
// Com o `react-native-gesture-handler` e `react-native-reanimated`, a decisão
// e o arraste rodam na UI thread como worklet, sem re-renderizar o cartão
// durante o movimento. O cartão só pega o dedo depois de andar
// `ARRANQUE_DO_DESLIZE` de lado, e um movimento de cima para baixo antes
// disso desiste (`failOffsetY`).
//
// A regra de quando vale e para onde vai mora em `nucleo/deslize`.
//
// ---------- todo gesto tem outro caminho ----------
// A direita é o mesmo +1 do botão; a esquerda tem a ação acessível do
// cartão e a barra da seleção. Quem não arrasta não perde nada.
export function Deslizavel({
  direita,
  esquerda,
  testID,
  children,
}: {
  direita: AcaoDoDeslize | null;
  esquerda: AcaoDoDeslize | null;
  testID?: string;
  children: ReactNode;
}) {
  const reduzido = useMovimentoReduzido();
  const x = useSharedValue(0);
  const larguraSV = useSharedValue(0);
  // Se o dedo já cruzou o limiar, para o toque leve na ida e na volta.
  const passou = useSharedValue(false);
  const temDireita = Boolean(direita);
  const temEsquerda = Boolean(esquerda);

  const tocarHaptico = useCallback(() => {
    void Haptics.selectionAsync();
  }, []);

  const dispararAcao = useCallback(
    (lado: Lado) => {
      if (lado === "direita") direita?.aoSoltar();
      else esquerda?.aoSoltar();
    },
    [direita, esquerda]
  );

  // As callbacks rodam na UI thread como worklets; apenas o háptico e o
  // disparo da ação ao soltar voltam para a JS thread via `runOnJS`.
  const gesto = Gesture.Pan()
    .withTestId(testID ?? "deslize")
    .activeOffsetX([-ARRANQUE_DO_DESLIZE, ARRANQUE_DO_DESLIZE])
    .failOffsetY([-ARRANQUE_DO_DESLIZE, ARRANQUE_DO_DESLIZE])
    .onUpdate((e) => {
      "worklet";
      const dx = e.translationX;
      const largura = larguraSV.value;
      const lados = { direita: temDireita, esquerda: temEsquerda };
      x.value = deslocamento(dx, largura, lados);
      // O toque leve ao cruzar o limiar diz "soltando aqui, vale" — e de
      // novo se o dedo volta, para a pessoa saber que desistiu.
      const limiar = limiarDo(largura);
      const cruzou = Math.abs(dx) >= limiar && lados[ladoDe(dx)];
      if (cruzou !== passou.value) {
        passou.value = cruzou;
        runOnJS(tocarHaptico)();
      }
    })
    .onEnd((e) => {
      "worklet";
      const largura = larguraSV.value;
      const limiar = limiarDo(largura);
      const lados = { direita: temDireita, esquerda: temEsquerda };
      // A velocidade do RNGH é em pontos por segundo; a regra usa por ms.
      const lado = ladoAoSoltar(e.translationX, e.velocityX / 1000, limiar, lados);
      passou.value = false;
      // Com o "reduzir movimento" ligado, o cartão volta de uma vez: o dedo
      // levou o cartão, mas a volta é do app (ADR 0054).
      x.value = reduzido ? 0 : withSpring(0, { damping: 20, stiffness: 220 });
      if (lado) runOnJS(dispararAcao)(lado);
    })
    .onFinalize((_e, sucesso) => {
      "worklet";
      // Se o gesto foi cancelado (a lista ficou com o dedo, ou o toque
      // foi interrompido), o cartão volta sem agir.
      if (!sucesso) {
        passou.value = false;
        x.value = reduzido ? 0 : withSpring(0, { damping: 20, stiffness: 220 });
      }
    });

  const estiloCartao = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));

  // O rótulo de trás só aparece com o cartão andando: parado, o fundo não
  // pode vazar pelo canto redondo do cartão.
  const estiloDireita = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [0, 16], [0, 1], "clamp"),
  }));

  const estiloEsquerda = useAnimatedStyle(() => ({
    opacity: interpolate(x.value, [-16, 0], [1, 0], "clamp"),
  }));

  const fundo = (lado: Lado) => {
    const acao = lado === "direita" ? direita : esquerda;
    if (!acao) return null;
    return (
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[
          StyleSheet.absoluteFill,
          {
            borderRadius: raio.grande,
            backgroundColor: acao.fundo,
            justifyContent: "center",
            alignItems: lado === "direita" ? "flex-start" : "flex-end",
            paddingHorizontal: espaco.folgado,
          },
          lado === "direita" ? estiloDireita : estiloEsquerda,
        ]}
      >
        <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 18, color: acao.tinta }}>
          {acao.rotulo}
        </Text>
      </Animated.View>
    );
  };

  return (
    <View
      onLayout={(e) => {
        larguraSV.value = e.nativeEvent.layout.width;
      }}
    >
      {fundo("direita")}
      {fundo("esquerda")}
      <GestureDetector gesture={gesto}>
        <Animated.View testID={testID} style={estiloCartao}>
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
