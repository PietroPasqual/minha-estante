import * as Haptics from "expo-haptics";
import { useState, type ReactNode } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";

import { useMovimentoReduzido } from "@/design/acessibilidade";
import { espaco, familias, raio } from "@/design/tokens";
import {
  ARRANQUE_DO_DESLIZE,
  deslocamento,
  ladoAoSoltar,
  ladoDe,
  limiarDo,
  type Lado,
  type LadosComAcao,
} from "@/nucleo/deslize";

export type AcaoDoDeslize = {
  // o que aparece atrás do cartão, e diz o que vai acontecer ao soltar
  rotulo: string;
  fundo: string;
  tinta: string;
  aoSoltar: () => void;
};

// ---------- o cartão que desliza (Passo 16w, ADR 0072) ----------
// Com o `react-native-gesture-handler`, que decide a direção no lado nativo:
// o cartão só pega o dedo depois de andar `ARRANQUE_DO_DESLIZE` de lado, e
// um movimento de cima para baixo antes disso desiste (`failOffsetY`). Aí
// quem fica com o gesto é a rolagem da lista, como em qualquer lista do
// sistema. O toque (abrir, estrela, +1 de dentro) continua sendo do cartão.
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
  // Num `useState`, e não num `useRef(...).current`: o valor é lido ao
  // desenhar (o `transform` e o fundo), e ref não se lê no desenho.
  const [x] = useState(() => new Animated.Value(0));
  const [largura, setLargura] = useState(0);
  // Se o dedo já cruzou o limiar, para o toque leve na ida e na volta.
  const [passou, setPassou] = useState(false);
  const lados: LadosComAcao = { direita: Boolean(direita), esquerda: Boolean(esquerda) };
  const acoes: Record<Lado, AcaoDoDeslize | null> = { direita, esquerda };
  const limiar = limiarDo(largura);
  const cruzaOLimiar = (dx: number) => Math.abs(dx) >= limiar && lados[ladoDe(dx)];

  // Com o "reduzir movimento" ligado, o cartão volta de uma vez: o dedo
  // levou o cartão, mas a volta é do app (ADR 0054).
  const voltar = () => {
    setPassou(false);
    if (reduzido) {
      x.setValue(0);
      return;
    }
    Animated.spring(x, { toValue: 0, useNativeDriver: true, bounciness: 0, speed: 20 }).start();
  };

  // As callbacks rodam na thread de JavaScript (`runOnJS`), onde estão as
  // regras e o `Animated`. O gesto em si é reconhecido nativamente.
  const gesto = Gesture.Pan()
    .withTestId(testID ?? "deslize")
    .activeOffsetX([-ARRANQUE_DO_DESLIZE, ARRANQUE_DO_DESLIZE])
    .failOffsetY([-ARRANQUE_DO_DESLIZE, ARRANQUE_DO_DESLIZE])
    .runOnJS(true)
    .onUpdate((e) => {
      const dx = e.translationX;
      x.setValue(deslocamento(dx, largura, lados));
      // O toque leve ao cruzar o limiar diz "soltando aqui, vale" — e de
      // novo se o dedo volta, para a pessoa saber que desistiu.
      const cruzou = cruzaOLimiar(dx);
      if (cruzou !== passou) {
        setPassou(cruzou);
        void Haptics.selectionAsync();
      }
    })
    .onEnd((e) => {
      // A velocidade do RNGH é em pontos por segundo; a regra usa por ms.
      const lado = ladoAoSoltar(e.translationX, e.velocityX / 1000, limiar, lados);
      voltar();
      if (lado) acoes[lado]?.aoSoltar();
    })
    .onFinalize((_e, sucesso) => {
      // Se o gesto foi cancelado (a lista ficou com o dedo, ou o toque
      // foi interrompido), o cartão volta sem agir.
      if (!sucesso) voltar();
    });

  // O rótulo de trás só aparece com o cartão andando: parado, o fundo não
  // pode vazar pelo canto redondo do cartão.
  const visivel = (lado: Lado) =>
    x.interpolate({
      inputRange: lado === "direita" ? [0, 16] : [-16, 0],
      outputRange: lado === "direita" ? [0, 1] : [1, 0],
      extrapolate: "clamp",
    });

  const fundo = (lado: Lado) => {
    const acao = acoes[lado];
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
            opacity: visivel(lado),
          },
        ]}
      >
        <Text style={{ fontFamily: familias.display, fontSize: 18, color: acao.tinta }}>
          {acao.rotulo}
        </Text>
      </Animated.View>
    );
  };

  return (
    <View onLayout={(e) => setLargura(e.nativeEvent.layout.width)}>
      {fundo("direita")}
      {fundo("esquerda")}
      <GestureDetector gesture={gesto}>
        <Animated.View testID={testID} style={{ transform: [{ translateX: x }] }}>
          {children}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
