import { Pressable, ScrollView, Text, View, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { IconeCasa, IconePessoa, IconeVoltar } from "@/componentes/Icones";
import { Marca, Pilha } from "@/componentes/Marca";
import { useTema } from "@/design/tema";
import { ALVO_MINIMO, borda, espaco, familias, tipografia } from "@/design/tokens";

type Props = {
  titulo?: string;
  comMarca?: boolean;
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
export function Masthead({
  titulo,
  comMarca = false,
  naAba = false,
}: {
  titulo?: string;
  comMarca?: boolean;
  naAba?: boolean;
}) {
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
        borderBottomWidth: 3,
        borderBottomColor: cor.red,
        paddingTop: inserções.top + espaco.respiro,
        paddingBottom: espaco.respiro,
        paddingLeft: naAba ? espaco.folgado : espaco.respiro,
        paddingRight: espaco.respiro,
        flexDirection: "row",
        alignItems: "center",
        gap: espaco.apertado,
      }}
    >
      {naAba ? (
        comMarca ? (
          <Marca tamanho={18} />
        ) : (
          <>
            <Pilha tamanho={22} />
            {tituloDaTela}
          </>
        )
      ) : (
        <>
          <BotaoDoTopo rotulo="Voltar" aoTocar={voltar}>
            <IconeVoltar tamanho={26} cor={cor.mastInk} />
          </BotaoDoTopo>
          {tituloDaTela}
        </>
      )}
      <View style={{ flex: 1 }} />
      {naAba ? (
        <BotaoDoTopo rotulo="Conta" aoTocar={() => router.push("/conta")}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 999,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: cor.red,
              borderWidth: borda.padrao,
              borderColor: cor.mastInk,
            }}
          >
            <IconePessoa tamanho={18} cor={cor.sobreRed} />
          </View>
        </BotaoDoTopo>
      ) : (
        <BotaoDoTopo rotulo="Início" aoTocar={irAoInicio}>
          <IconeCasa tamanho={24} cor={cor.mastInk} />
        </BotaoDoTopo>
      )}
    </View>
  );
}

function BotaoDoTopo({
  rotulo,
  aoTocar,
  children,
}: {
  rotulo: string;
  aoTocar: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={({ pressed }) => ({
        width: ALVO_MINIMO.android,
        height: ALVO_MINIMO.android,
        alignItems: "center",
        justifyContent: "center",
        opacity: pressed ? 0.6 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

// ---------- o fim da rolagem fica acima da barra do sistema ----------
// O app desenha atrás da barra de navegação do Android (e do indicador do
// iPhone). Nas abas, a barra de abas já reserva esse espaço; numa tela
// aberta por cima, nada reservava — e o último botão ficava embaixo do
// "voltar" do sistema, que levava o toque (o defeito do Perfil, no
// primeiro APK). A folga pedida pela tela soma com a do sistema.
export function Tela({ titulo, comMarca, naAba = false, children, contentContainerStyle }: Props) {
  const { cor } = useTema();
  const inserções = useSafeAreaInsets();
  const { paddingBottom: pedida, ...resto } = contentContainerStyle ?? {};
  const folga = typeof pedida === "number" ? pedida : espaco.folgado;

  return (
    <View style={{ flex: 1, backgroundColor: cor.paper }}>
      <Masthead titulo={titulo} comMarca={comMarca} naAba={naAba} />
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

export function TituloDeSecao({ children }: { children: string }) {
  const { cor } = useTema();

  return (
    <View style={{ gap: espaco.respiro }}>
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
