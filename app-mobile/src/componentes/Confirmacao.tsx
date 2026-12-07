import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { Cartao } from "@/componentes/Cartao";
import { BotaoDeAcao } from "@/componentes/Formulario";
import { entradaDaFolha, useMovimentoReduzido } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { espaco, raio, tipografia } from "@/design/tokens";

// ---------- a confirmação no papel do app, e não a caixa do sistema ----------
// O Alert do Android vinha cinza, com os botões em maiúsculas na cor do
// sistema: parecia outro app no meio da estante. Esta é o cartão do app
// sobre o véu. A ação que não volta atrás é o botão cheio, em vermelho; a
// saída é o discreto, e é também o que o voltar do Android e o toque fora
// do cartão fazem.
//
// Sem `rotuloDaAcao`, é só um aviso: um botão, o de fechar.
export function Confirmacao({
  visivel,
  titulo,
  texto,
  rotuloDaAcao,
  rotuloDaSaida = "Cancelar",
  aoConfirmar,
  aoCancelar,
}: {
  visivel: boolean;
  titulo: string;
  texto: string;
  rotuloDaAcao?: string;
  rotuloDaSaida?: string;
  aoConfirmar?: () => void;
  aoCancelar: () => void;
}) {
  const { cor } = useTema();
  const movimentoReduzido = useMovimentoReduzido();

  return (
    <Modal
      visible={visivel}
      transparent
      animationType={entradaDaFolha(movimentoReduzido)}
      onRequestClose={aoCancelar}
      statusBarTranslucent
    >
      <View style={{ flex: 1, justifyContent: "center", padding: espaco.folgado }}>
        <Pressable
          onPress={aoCancelar}
          accessibilityRole="button"
          accessibilityLabel={`${rotuloDaSaida}: fechar sem mudar nada`}
          style={StyleSheet.absoluteFill}
        >
          <View style={[StyleSheet.absoluteFill, { backgroundColor: cor.veu }]} />
        </Pressable>
        <View accessibilityViewIsModal>
          <Cartao arredondamento={raio.grande} style={{ backgroundColor: cor.paper }}>
            <View style={{ padding: espaco.folgado, gap: espaco.padrao }}>
              <Text
                accessibilityRole="header"
                style={{
                  fontFamily: tipografia.secao.familia,
                  fontSize: tipografia.secao.tamanho,
                  lineHeight: tipografia.secao.entrelinha,
                  color: cor.ink,
                }}
              >
                {titulo}
              </Text>
              <Text style={{ fontSize: tipografia.corpo.tamanho, lineHeight: 24, color: cor.ink }}>
                {texto}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
                <View style={{ flexGrow: 1, flexBasis: 120 }}>
                  <BotaoDeAcao rotulo={rotuloDaSaida} aoTocar={aoCancelar} discreto />
                </View>
                {rotuloDaAcao && aoConfirmar ? (
                  <View style={{ flexGrow: 1, flexBasis: 120 }}>
                    <BotaoDeAcao rotulo={rotuloDaAcao} aoTocar={aoConfirmar} />
                  </View>
                ) : null}
              </View>
            </View>
          </Cartao>
        </View>
      </View>
    </Modal>
  );
}
