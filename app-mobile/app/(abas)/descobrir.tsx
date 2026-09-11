import { Text } from "react-native";

import { Sombra } from "@/componentes/Sombra";
import { Tela } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { espaco, familias } from "@/design/tokens";

export default function Descobrir() {
  const { cor } = useTema();

  return (
    <Tela titulo="Descobrir">
      <Sombra>
        <Text
          style={{
            fontFamily: familias.corpo,
            fontSize: 16,
            lineHeight: 24,
            color: cor.ink,
            padding: espaco.padrao,
          }}
        >
          Destino montado pela fundação. O conteúdo chega no passo próprio.
        </Text>
      </Sombra>
    </Tela>
  );
}
