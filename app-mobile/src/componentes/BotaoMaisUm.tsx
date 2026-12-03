import { Pressable, Text } from "react-native";

import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { espaco, familias, raio } from "@/design/tokens";

// ---------- o +1 é um botão neutro (Passo 16c, ADR 0058; ADR 0062) ----------
// Era um quadrado vermelho em cada cartão: na Estante, cinco ou seis na
// mesma tela, junto do selo "Lendo", do "Faltam", da barra — o vermelho
// deixava de dizer qualquer coisa. Ele continua neutro, agora no botão
// secundário do Steely: o tom de cima da superfície, canto de 12, sem
// borda. É o mesmo nos três lugares que avançam um capítulo (o cartão da
// Estante, a mesa da Pilha e o detalhe da obra).
export function BotaoMaisUm({
  rotulo,
  aoTocar,
  larguraMinima = 56,
  altura = 44,
}: {
  rotulo: string;
  aoTocar: () => void;
  larguraMinima?: number;
  altura?: number;
}) {
  const { cor } = useTema();

  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={({ pressed }) => ({
        minWidth: larguraMinima,
        minHeight: altura,
        paddingHorizontal: espaco.padrao,
        borderRadius: raio.medio,
        backgroundColor: cor.surface2,
        opacity: pressed ? 0.7 : 1,
        justifyContent: "center",
        alignItems: "center",
      })}
    >
      <Text
        maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
        style={{ fontFamily: familias.display, fontSize: 16, color: cor.ink }}
      >
        +1
      </Text>
    </Pressable>
  );
}
