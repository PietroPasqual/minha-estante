import { Text, View, type ViewStyle } from "react-native";

import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";

// ---------- a linha da Descobrir tem moldura (Passo 16c, ADR 0058) ----------
// O `.em-alta-item` / `.pv-item` do site: fundo de superfície, borda de
// tinta e canto de 8. Sem ela, capa, texto e botão ficavam soltos no
// papel, e não dava para ver onde uma sugestão acabava e a outra começava
// (o print do dono, com os "＋ Fila" flutuando). As duas listas da
// Descobrir usam a MESMA caixa, como no site: aparecem na mesma rolagem.
export function LinhaEmoldurada({
  children,
  alinhar = "center",
}: {
  children: React.ReactNode;
  alinhar?: ViewStyle["alignItems"];
}) {
  const { cor } = useTema();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: alinhar,
        gap: espaco.padrao,
        backgroundColor: cor.surface,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.medio,
        paddingVertical: 9,
        paddingHorizontal: 11,
      }}
    >
      {children}
    </View>
  );
}

// ---------- a lista vazia é uma caixa tracejada, e não uma frase solta ----------
// O `.empty` do site: o rostinho, o título na letra de cartaz e a frase,
// numa caixa de borda tracejada. A borda tracejada é inteira (os quatro
// lados): a de um lado só é que o Android não desenha (ver `Tracejado`).
export function CaixaVazia({ titulo, texto }: { titulo: string; texto: string }) {
  const { cor } = useTema();
  return (
    <View
      style={{
        alignItems: "center",
        gap: espaco.apertado,
        borderWidth: borda.padrao,
        borderStyle: "dashed",
        borderColor: cor.muted,
        borderRadius: raio.medio,
        paddingVertical: espaco.secao,
        paddingHorizontal: espaco.folgado,
      }}
    >
      <Text
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ fontFamily: familias.corpoBold, fontSize: 24, color: cor.muted }}
      >
        ( ・_・)
      </Text>
      <Text
        accessibilityRole="header"
        style={{
          fontFamily: familias.display,
          fontSize: 22,
          lineHeight: 26,
          textAlign: "center",
          textTransform: "uppercase",
          color: cor.ink,
        }}
      >
        {titulo}
      </Text>
      <Text
        style={{
          fontSize: tipografia.corpo.tamanho,
          lineHeight: tipografia.corpo.entrelinha,
          textAlign: "center",
          color: cor.muted,
        }}
      >
        {texto}
      </Text>
    </View>
  );
}
