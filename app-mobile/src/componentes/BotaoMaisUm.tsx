import { Pressable, Text } from "react-native";

import { Carimbo, DESLOCAMENTO_DO_CARIMBO } from "@/componentes/Carimbo";
import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { espaco, familias, raio } from "@/design/tokens";

// ---------- o +1 é um botão neutro (Passo 16c, ADR 0058; ADR 0062) ----------
// Era um quadrado vermelho em cada cartão: na Estante, cinco ou seis na
// mesma tela, junto do selo "Lendo", do "Faltam", da barra — o vermelho
// deixava de dizer qualquer coisa. Ele continua neutro, agora no botão
// secundário do Steely: o tom de cima da superfície, canto médio (ADR 0065), sem
// borda — e com o carimbo do site por baixo (Passo 16j). É o mesmo nos três lugares que avançam um capítulo (o cartão da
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

  // O carimbo do site (Passo 16j): o +1 é o que registra a leitura, e é
  // o botão que mais se aperta no app. A altura e a largura mínimas contam
  // a sombra, para o alvo de toque não encolher.
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={{ minWidth: larguraMinima, minHeight: altura }}
    >
      {({ pressed }) => (
        <Carimbo
          arredondamento={raio.medio}
          fundo={cor.surface2}
          pressionado={pressed}
          style={{ flexGrow: 1, minHeight: altura - DESLOCAMENTO_DO_CARIMBO }}
        >
          <Text
            maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
            style={{
              fontFamily: familias.corpoExtrabold,
              fontSize: 16,
              color: cor.ink,
              paddingHorizontal: espaco.padrao,
            }}
          >
            +1
          </Text>
        </Carimbo>
      )}
    </Pressable>
  );
}
