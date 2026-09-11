import { Text, View } from "react-native";

import { Sombra } from "@/componentes/Sombra";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { espaco, familias, tipografia } from "@/design/tokens";

export default function Pilha() {
  const { cor } = useTema();

  return (
    <Tela comMarca>
      <TituloDeSecao>Em cima da mesa</TituloDeSecao>
      <Sombra>
        <View style={{ padding: espaco.padrao, gap: espaco.apertado }}>
          <Text
            style={{
              fontFamily: familias.corpoExtrabold,
              fontSize: tipografia.rotulo.tamanho,
              letterSpacing: 1.1,
              textTransform: "uppercase",
              color: cor.muted,
            }}
          >
            Fundação
          </Text>
          <Text
            style={{ fontFamily: familias.corpo, fontSize: 16, lineHeight: 24, color: cor.ink }}
          >
            O esqueleto está de pé: tema seguindo o sistema, fontes embarcadas, barra com o lugar do
            quinto destino reservado. As lombadas e a sessão chegam no Passo 8.
          </Text>
        </View>
      </Sombra>
    </Tela>
  );
}
