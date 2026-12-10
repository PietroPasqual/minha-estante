import * as Haptics from "expo-haptics";
import { Pressable, Text, View } from "react-native";

import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio } from "@/design/tokens";
import type { Origem } from "@/recursos/perfil/seletor";

// Os dois caminhos para uma imagem do aparelho: a galeria e a câmera. Quem usa
// decide o que fazer com a escolha; aqui só o toque e o feedback.
export function BotoesDeImagem({
  aoEscolher,
  desligado = false,
  rotuloDaGaleria = "Escolher da galeria",
}: {
  aoEscolher: (origem: Origem) => void;
  desligado?: boolean;
  rotuloDaGaleria?: string;
}) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
      <Botao rotulo={rotuloDaGaleria} desligado={desligado} aoTocar={() => aoEscolher("galeria")} />
      <Botao rotulo="Tirar foto" desligado={desligado} aoTocar={() => aoEscolher("camera")} />
    </View>
  );
}

function Botao({
  rotulo,
  desligado,
  aoTocar,
}: {
  rotulo: string;
  desligado: boolean;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={() => {
        void Haptics.selectionAsync();
        aoTocar();
      }}
      disabled={desligado}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityState={{ disabled: desligado }}
      style={({ pressed }) => ({
        minHeight: 44,
        justifyContent: "center",
        paddingHorizontal: 14,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.medio,
        backgroundColor: cor.surface,
        opacity: desligado ? 0.45 : pressed ? 0.85 : 1,
      })}
    >
      <Text style={{ fontFamily: familias.corpoSemibold, fontSize: 14, color: cor.ink }}>
        {rotulo}
      </Text>
    </Pressable>
  );
}

export const SEM_PERMISSAO_DA_CAMERA =
  "Sem acesso à câmera. Libere nas configurações do aparelho ou escolha da galeria.";
