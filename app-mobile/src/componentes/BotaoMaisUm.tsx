import { Pressable, Text, View } from "react-native";

import { Sombra } from "@/componentes/Sombra";
import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { borda, deslocamentoDaSombra, espaco, familias, raio } from "@/design/tokens";

// ---------- o +1 é o botão de papel do site (Passo 16c, ADR 0058) ----------
// Era um quadrado vermelho em cada cartão: na Estante, cinco ou seis na
// mesma tela, junto do selo "Lendo", do "Faltam", da barra e do "+" do
// canto — o vermelho deixava de dizer qualquer coisa. No site, o "+" do
// cartão é o `.stepper`: papel, borda de tinta e a sombra deslocada. É
// o mesmo aqui, nos três lugares que avançam um capítulo (o cartão da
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
  const deslocamento = deslocamentoDaSombra.padrao;

  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      // A sombra fica fora da caixa: a margem guarda o lugar dela, para
      // não encostar no vizinho.
      style={{ marginRight: deslocamento, marginBottom: deslocamento }}
    >
      {({ pressed }) => (
        <Sombra pressionado={pressed} arredondamento={raio.medio}>
          <View
            style={{
              minWidth: larguraMinima - 2 * borda.padrao,
              minHeight: altura - 2 * borda.padrao,
              paddingHorizontal: espaco.padrao,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text
              maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
              style={{ fontFamily: familias.corpoExtrabold, fontSize: 16, color: cor.ink }}
            >
              +1
            </Text>
          </View>
        </Sombra>
      )}
    </Pressable>
  );
}
