import { Pressable, ScrollView, Text, View, type ViewStyle } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Marca, Pilha } from "@/componentes/Marca";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, tipografia } from "@/design/tokens";

type Props = {
  titulo?: string;
  comMarca?: boolean;
  children?: React.ReactNode;
  contentContainerStyle?: ViewStyle;
};

export function Masthead({ titulo, comMarca = false }: { titulo?: string; comMarca?: boolean }) {
  const { cor } = useTema();
  const router = useRouter();
  const inserções = useSafeAreaInsets();

  return (
    <View
      style={{
        backgroundColor: cor.mastBg,
        borderBottomWidth: 3,
        borderBottomColor: cor.red,
        paddingTop: inserções.top + espaco.apertado,
        paddingBottom: espaco.padrao,
        paddingHorizontal: espaco.folgado,
        flexDirection: "row",
        alignItems: "center",
        gap: espaco.apertado,
      }}
    >
      {comMarca ? (
        <Marca tamanho={18} />
      ) : (
        <>
          <Pilha tamanho={22} />
          <Text
            style={{
              fontFamily: familias.display,
              fontSize: 18,
              letterSpacing: 0.8,
              textTransform: "uppercase",
              color: cor.mastInk,
            }}
          >
            {titulo}
          </Text>
        </>
      )}
      <View style={{ flex: 1 }} />
      <Pressable
        onPress={() => router.push("/conta")}
        accessibilityRole="button"
        accessibilityLabel="Conta"
        hitSlop={10}
        style={{
          width: 28,
          height: 28,
          borderRadius: 999,
          backgroundColor: cor.red,
          borderWidth: borda.padrao,
          borderColor: cor.mastInk,
        }}
      />
    </View>
  );
}

export function Tela({ titulo, comMarca, children, contentContainerStyle }: Props) {
  const { cor } = useTema();

  return (
    <View style={{ flex: 1, backgroundColor: cor.paper }}>
      <Masthead titulo={titulo} comMarca={comMarca} />
      <ScrollView
        contentContainerStyle={{
          padding: espaco.folgado,
          gap: espaco.padrao,
          ...contentContainerStyle,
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
