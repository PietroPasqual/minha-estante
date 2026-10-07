import { Pressable, ScrollView, Text, View, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Line } from "react-native-svg";

import { IconeCasa, IconePessoa, IconeVoltar } from "@/componentes/Icones";
import { Pilha } from "@/componentes/Marca";
import { Pontilhado } from "@/componentes/Pontilhado";
import { useTema } from "@/design/tema";
import { ALVO_MINIMO, borda, espaco, familias, raio, tipografia } from "@/design/tokens";

type Props = {
  titulo?: string;
  naAba?: boolean;
  children?: React.ReactNode;
  contentContainerStyle?: ViewStyle;
};

// ---------- o topo muda com o lugar da tela (Passo 16a, ADR 0056) ----------
// Nas quatro abas, o topo é a marca e a porta da Conta. Numa tela aberta
// POR CIMA (a Conta, o Perfil, uma obra), é o "voltar" e o "início": a
// porta da Conta ali empilhava uma Conta nova sobre a outra, e o "voltar"
// do aparelho passava a desfilar o histórico inteiro.
//
// O "início" desempilha tudo e para na Pilha — de qualquer profundidade,
// com um toque.
export function Masthead({ titulo, naAba = false }: { titulo?: string; naAba?: boolean }) {
  const { cor } = useTema();
  const router = useRouter();
  const inserções = useSafeAreaInsets();

  const irAoInicio = () => router.dismissTo("/");
  // Aberta por um link de fora, a tela não tem para onde voltar: o
  // "voltar" leva ao início, em vez de não fazer nada.
  const voltar = () => (router.canGoBack() ? router.back() : irAoInicio());

  const tituloDaTela = (
    <Text
      accessibilityRole="header"
      numberOfLines={1}
      style={{
        flexShrink: 1,
        fontFamily: familias.display,
        fontSize: 18,
        letterSpacing: 0.8,
        textTransform: "uppercase",
        color: cor.mastInk,
      }}
    >
      {titulo}
    </Text>
  );

  return (
    <View
      style={{
        backgroundColor: cor.mastBg,
        borderBottomWidth: 5,
        borderBottomColor: cor.red,
        paddingTop: inserções.top + espaco.apertado,
        paddingBottom: espaco.apertado,
        paddingHorizontal: espaco.padrao,
        flexDirection: "row",
        alignItems: "center",
        gap: espaco.apertado,
        overflow: "hidden",
      }}
    >
      <TexturaDoTopo />
      {naAba ? (
        <MarcaDoTopo />
      ) : (
        <>
          <BotaoDoTopo rotulo="Voltar" aoTocar={voltar}>
            <IconeVoltar tamanho={24} cor={cor.mastInk} />
          </BotaoDoTopo>
          {tituloDaTela}
        </>
      )}
      <View style={{ flex: 1 }} />
      {naAba ? (
        // A pessoa do topo abre o Perfil, como no site; as Configurações
        // são a outra aba dele (Passo 16e, ADR 0060).
        <BotaoDoTopo rotulo="Perfil" aoTocar={() => router.push("/perfil")}>
          <IconePessoa tamanho={22} cor={cor.mastInk} />
        </BotaoDoTopo>
      ) : (
        <BotaoDoTopo rotulo="Início" aoTocar={irAoInicio}>
          <IconeCasa tamanho={22} cor={cor.mastInk} />
        </BotaoDoTopo>
      )}
    </View>
  );
}

// ---------- o topo do site (Passo 16b, ADR 0057) ----------
// O `.masthead` da web: a grade de pontos clara e as listras em diagonal
// à direita, quase invisíveis, sobre o fundo escuro. Um desenho, sem toque.
function TexturaDoTopo() {
  const { cor } = useTema();
  return (
    <>
      <Pontilhado cor={cor.mastInk} opacidade={0.07} passo={12} />
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ position: "absolute", top: 0, bottom: 0, right: 0, width: "62%" }}
      >
        <Svg width="100%" height="100%">
          {Array.from({ length: 22 }, (_, i) => (
            <Line
              key={i}
              x1={i * 16 - 60}
              y1={140}
              x2={i * 16}
              y2={0}
              stroke={cor.mastInk}
              strokeOpacity={0.07}
              strokeWidth={2}
            />
          ))}
        </Svg>
      </View>
    </>
  );
}

// A marca numa caixa de borda clara, com o cursor vermelho piscando no fim
// (aqui, parado): o logotipo do topo do site.
function MarcaDoTopo() {
  const { cor } = useTema();
  return (
    <View
      accessibilityRole="header"
      accessibilityLabel="Estanty"
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        borderWidth: borda.padrao,
        borderColor: cor.mastInk,
        borderRadius: 4,
        paddingLeft: 6,
        paddingRight: 8,
        paddingVertical: 2,
      }}
    >
      <Pilha tamanho={30} />
      <Text
        style={{
          fontFamily: familias.display,
          fontSize: 24,
          lineHeight: 32,
          letterSpacing: 0.5,
          textTransform: "uppercase",
          color: cor.mastInk,
        }}
      >
        Estanty
      </Text>
      <View style={{ width: 3, height: 18, backgroundColor: cor.red, borderRadius: 1 }} />
    </View>
  );
}

// O botão quadrado do topo do site: borda clara e a sombra deslocada. O
// alvo do toque é de 48; o quadrado desenhado, de 40.
function BotaoDoTopo({
  rotulo,
  aoTocar,
  children,
}: {
  rotulo: string;
  aoTocar: () => void;
  children: React.ReactNode;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={{
        width: ALVO_MINIMO.android,
        height: ALVO_MINIMO.android,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {({ pressed }) => (
        <View style={{ width: 43, height: 43 }}>
          <View
            style={{
              position: "absolute",
              left: 3,
              top: 3,
              width: 40,
              height: 40,
              borderRadius: raio.medio,
              backgroundColor: cor.mastInk,
            }}
          />
          <View
            style={{
              width: 40,
              height: 40,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: borda.padrao,
              borderColor: cor.mastInk,
              borderRadius: raio.medio,
              backgroundColor: cor.mastBg,
              transform: pressed ? [{ translateX: 2 }, { translateY: 2 }] : undefined,
            }}
          >
            {children}
          </View>
        </View>
      )}
    </Pressable>
  );
}

// ---------- o fim da rolagem fica acima da barra do sistema ----------
// O app desenha atrás da barra de navegação do Android (e do indicador do
// iPhone). Nas abas, a barra de abas já reserva esse espaço; numa tela
// aberta por cima, nada reservava — e o último botão ficava embaixo do
// "voltar" do sistema, que levava o toque (o defeito do Perfil, no
// primeiro APK). A folga pedida pela tela soma com a do sistema.
export function Tela({ titulo, naAba = false, children, contentContainerStyle }: Props) {
  const { cor } = useTema();
  const inserções = useSafeAreaInsets();
  const { paddingBottom: pedida, ...resto } = contentContainerStyle ?? {};
  const folga = typeof pedida === "number" ? pedida : espaco.folgado;

  return (
    <View style={{ flex: 1, backgroundColor: cor.paper }}>
      <Pontilhado cor={cor.ink} opacidade={0.05} />
      <Masthead titulo={titulo} naAba={naAba} />
      <ScrollView
        contentContainerStyle={{
          padding: espaco.folgado,
          gap: espaco.padrao,
          ...resto,
          paddingBottom: folga + (naAba ? 0 : inserções.bottom),
        }}
      >
        {children}
      </ScrollView>
    </View>
  );
}

// ---------- a seção respira antes do título (Passo 16c, ADR 0058) ----------
// Com só o vão da rolagem (12), o título encostava na sombra do cartão de
// cima e as seções pareciam uma lista só ("Últimos progressos" colado na
// mesa da Pilha, os grupos da Conta). O site abre o `.cab-secao` com 22
// em cima; aqui, 12 da rolagem e mais 8 do título.
export function TituloDeSecao({ children }: { children: string }) {
  const { cor } = useTema();

  return (
    <View style={{ gap: espaco.respiro, marginTop: espaco.apertado }}>
      <Text
        style={{
          fontFamily: familias.display,
          fontSize: tipografia.secao.tamanho,
          lineHeight: tipografia.secao.entrelinha,
          textTransform: "uppercase",
          letterSpacing: 0.4,
          color: cor.ink,
        }}
      >
        {children}
      </Text>
      <View style={{ width: 34, height: 3, backgroundColor: cor.red }} />
    </View>
  );
}
