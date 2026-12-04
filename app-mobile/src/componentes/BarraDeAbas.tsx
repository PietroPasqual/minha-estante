import * as Haptics from "expo-haptics";
import { Tabs, useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Carimbo, DESLOCAMENTO_DO_CARIMBO } from "@/componentes/Carimbo";
import {
  IconeCasa,
  IconeGlobo,
  IconeLivroAberto,
  IconeLivroFechado,
  IconeMais,
  IconePessoas,
} from "@/componentes/Icones";
import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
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
  pilha: "Home",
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
        fontFamily: familias.corpoSemibold,
        fontSize: 12,
        textAlign: "center",
        color: cor,
      }}
    >
      {texto}
    </Text>
  );
}

// ---------- o "+" no meio da barra (ADR 0062) ----------
// A barra do Steely: as abas dos dois lados e, no meio, o botão redondo de
// criar. Aqui ele abre a obra nova — a ação que mais se repete no app e
// que antes era um botão flutuante só da Estante, longe das outras abas.
//
// Ele é AÇÃO, não destino: um círculo com o "+", com o nome embaixo, que
// nunca fica "marcado". O "você está aqui" é outra coisa — o ícone e o
// nome da aba aberta no vermelho, com a pílula clara atrás do ícone. Foi a
// confusão do Ler vermelho fixo no meio da barra (Passo 16c, ADR 0058): um
// destino pintado de destaque parecia selecionado. O "+" não é destino, e
// o desenho dele diz isso.
export function BarraDeAbas({ state, navigation }: PropsDaBarra) {
  const { cor } = useTema();
  const router = useRouter();
  const inserções = useSafeAreaInsets();

  const irPara = (destino: Destino) => {
    const rota = ROTAS[destino];
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate(rota);
  };

  const adicionar = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push("/obra/nova");
  };

  const estaAtivo = (destino: Destino) => state.routes[state.index]?.name === ROTAS[destino];

  // Um destino fora desta fase não ocupa lugar: a vaga vazia da Social
  // espremia as outras abas.
  const visiveis = destinos.filter((destino) => DESTINOS_DA_FASE_1.includes(destino));
  const meio = Math.ceil(visiveis.length / 2);

  const aba = (destino: Destino) => {
    const ativo = estaAtivo(destino);
    const Icone = ICONES[destino];
    const tinta = ativo ? cor.red : cor.muted;

    return (
      <Pressable
        key={destino}
        onPress={() => irPara(destino)}
        accessibilityRole="button"
        accessibilityLabel={ROTULOS[destino]}
        accessibilityState={{ selected: ativo }}
        style={{ flex: 1, alignItems: "center", gap: 2, minHeight: 56, paddingTop: 2 }}
      >
        <View
          style={{
            width: 52,
            height: 30,
            borderRadius: raio.pequeno,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: ativo ? tom(cor.red, 0.14) : "transparent",
          }}
        >
          <Icone tamanho={22} cor={tinta} />
        </View>
        <Rotulo texto={ROTULOS[destino]} cor={ativo ? cor.red : cor.muted} />
      </Pressable>
    );
  };

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "flex-start",
        borderTopWidth: borda.padrao,
        borderTopColor: cor.linha,
        backgroundColor: cor.paper,
        paddingTop: espaco.apertado,
        paddingBottom: Math.max(inserções.bottom, espaco.apertado),
        paddingHorizontal: espaco.apertado,
      }}
    >
      {visiveis.slice(0, meio).map(aba)}
      <Pressable
        onPress={adicionar}
        accessibilityRole="button"
        accessibilityLabel="Adicionar obra"
        style={{ flex: 1, alignItems: "center", gap: 2, minHeight: 56 }}
      >
        {({ pressed }) => (
          <>
            {/* O carimbo do site (Passo 16j): borda de 2 na tinta e a sombra
                dura; ao tocar, o círculo desce sobre ela. 46 + 3 da sombra,
                subindo 17, terminam na altura dos ícones das abas (2 + 30);
                a margem de 3 à esquerda devolve o centro. */}
            <Carimbo
              arredondamento={raio.medio}
              fundo={cor.red}
              pressionado={pressed}
              style={{ width: 46, height: 46, marginTop: -17, marginLeft: DESLOCAMENTO_DO_CARIMBO }}
            >
              <IconeMais tamanho={24} cor={cor.sobreRed} />
            </Carimbo>
            <Rotulo texto="Adicionar" cor={cor.muted} />
          </>
        )}
      </Pressable>
      {visiveis.slice(meio).map(aba)}
    </View>
  );
}
