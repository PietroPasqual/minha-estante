import * as Haptics from "expo-haptics";
import { Tabs } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  IconeCasa,
  IconeGlobo,
  IconeLivroAberto,
  IconeLivroFechado,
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

// ---------- os ícones da barra (Passo 16d, ADR 0059) ----------
// Os do site: a Estante é o livro fechado e a descoberta é o globo (o
// "For you" da `.bottom-nav` da web, que é a mesma seção). A Pilha era a
// pasta — que no site quer dizer PASTA, as obras da mesma série juntas —
// e virou a casa: é o início, a mesma casa do botão "Início" do topo.
const ICONES = {
  pilha: IconeCasa,
  estante: IconeLivroFechado,
  ler: IconeLivroAberto,
  descobrir: IconeGlobo,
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

        const Icone = ICONES[destino];
        const tinta = ativo ? cor.ink : cor.muted;

        // ---------- o vermelho quer dizer "você está aqui" (Passo 16c, ADR 0058) ----------
        // O Ler era um quadrado vermelho fixo, um degrau acima da barra. No
        // celular do dono ele parecia a aba marcada — com a Descobrir aberta
        // —, e foi o que ele perguntou: "esse laranja é quando está
        // selecionado?". Agora as quatro abas são desenhadas igual, como na
        // `.bottom-nav` do site, e o vermelho fica só na aba aberta: o risco
        // em cima e o ícone. O Ler continua no meio (ADR 0004).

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
                  width: 30,
                  height: 4,
                  borderBottomLeftRadius: 3,
                  borderBottomRightRadius: 3,
                  backgroundColor: cor.red,
                }}
              />
            ) : null}
            <Icone tamanho={22} cor={ativo ? cor.red : tinta} />
            <Rotulo texto={ROTULOS[destino]} cor={tinta} />
          </Pressable>
        );
      })}
    </View>
  );
}
