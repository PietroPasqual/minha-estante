import { Pressable, Text, View } from "react-native";

import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio } from "@/design/tokens";

// ---------- o aviso que pode voltar atrás ----------
// Na web é um toast de 5 segundos. Aqui ele fica até a pessoa fechar ou
// fazer outra coisa: um prazo curto para desfazer não serve a quem lê com
// leitor de tela, nem a quem só percebeu o engano na segunda olhada.
export function AvisoComDesfazer({
  texto,
  aoDesfazer,
  aoFechar,
}: {
  texto: string;
  aoDesfazer?: () => void;
  aoFechar: () => void;
}) {
  const { cor } = useTema();
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: "row",
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pequeno,
        backgroundColor: cor.surface,
        overflow: "hidden",
      }}
    >
      <View testID="faixa-do-aviso" style={{ width: 4, backgroundColor: cor.red }} />
      <View
        style={{
          flex: 1,
          flexDirection: "row",
          alignItems: "center",
          gap: espaco.apertado,
          paddingLeft: espaco.padrao,
        }}
      >
        <Text
          style={{
            flex: 1,
            paddingVertical: espaco.padrao,
            fontFamily: familias.corpoBold,
            fontSize: 14,
            color: cor.ink,
          }}
        >
          {texto}
        </Text>
        {aoDesfazer ? (
          <Pressable
            onPress={aoDesfazer}
            accessibilityRole="button"
            accessibilityLabel="Desfazer"
            style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: espaco.apertado }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.red }}>
              Desfazer
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={aoFechar}
          accessibilityRole="button"
          accessibilityLabel="Fechar o aviso"
          style={{
            minWidth: 44,
            minHeight: 44,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 16, color: cor.muted }}>✕</Text>
        </Pressable>
      </View>
    </View>
  );
}
