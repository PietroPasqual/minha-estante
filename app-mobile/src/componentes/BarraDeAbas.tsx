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
        fontFamily: familias.corpoBold,
        fontSize: 12,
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
        borderTopWidth: borda.enfase,
        borderTopColor: cor.ink,
        backgroundColor: cor.paper,
        paddingTop: espaco.respiro,
        paddingBottom: Math.max(inserções.bottom, espaco.apertado),
        paddingHorizontal: espaco.apertado,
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
              style={{ flex: 1, alignItems: "center", gap: 3, marginTop: -espaco.folgado }}
            >
              {/* O botão central (ADR 0004): o quadrado vermelho com a
                  sombra deslocada do site, um degrau acima da barra. */}
              <View style={{ width: 55, height: 43 }}>
                <View
                  style={{
                    position: "absolute",
                    left: 3,
                    top: 3,
                    width: 52,
                    height: 40,
                    borderRadius: raio.grande,
                    backgroundColor: cor.ink,
                  }}
                />
                <View
                  style={{
                    width: 52,
                    height: 40,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: cor.red,
                    borderWidth: borda.padrao,
                    borderColor: cor.ink,
                    borderRadius: raio.grande,
                  }}
                >
                  <IconeLivroAberto tamanho={22} cor={cor.sobreRed} />
                </View>
              </View>
              <Rotulo texto={ROTULOS[destino]} cor={ativo ? cor.ink : cor.muted} />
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
              gap: 3,
              minHeight: 54,
              paddingTop: 9,
              justifyContent: "flex-end",
            }}
          >
            {/* O risco vermelho em cima da aba ativa (`.bnav-marca` do site). */}
            {ativo ? (
              <View
                style={{
                  position: "absolute",
                  top: -espaco.respiro,
                  width: 26,
                  height: 3,
                  borderBottomLeftRadius: 3,
                  borderBottomRightRadius: 3,
                  backgroundColor: cor.red,
                }}
              />
            ) : null}
            <Icone tamanho={22} cor={tinta} />
            <Rotulo texto={ROTULOS[destino]} cor={tinta} />
          </Pressable>
        );
      })}
    </View>
  );
}
