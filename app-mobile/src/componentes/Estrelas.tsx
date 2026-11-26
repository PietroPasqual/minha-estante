import { Pressable, Text, View } from "react-native";

import { useTema } from "@/design/tema";
import { espaco } from "@/design/tokens";

// ---------- a escala é 1–10, e não 1–5 ----------
// Cinco estrelas, cada METADE valendo um ponto. É o que o
// `components/Estrelas.jsx` da web desenha e o que `obras_rating_check`
// permite (`rating >= 0 and rating <= 10`). A primeira versão disto aqui
// gravava 0,5 a 5,0: quem desse 4 estrelas no app veria 2 na web, e quem
// desse 4 na web veria 5 cheias no app. Nada estoura — os dois lados só
// mostram a nota errada da mesma linha.
export const NOTA_MAXIMA = 10;
export const ESTRELAS = 5;
export const PASSO = 1;

const LARGURA = 30;
const ALTURA = 44;

export const rotuloDaNota = (nota: number | null | undefined): string =>
  nota === null || nota === undefined ? "sem nota" : `${nota} de ${NOTA_MAXIMA}`;

// ---------- a meia estrela é recortada, e não um caractere ----------
// Existe glifo de meia estrela em Unicode, e ele não está em toda fonte de
// sistema: onde falta sai o retângulo vazio, e a pessoa vê a nota virar um
// defeito. Duas camadas do MESMO "★" — uma apagada por baixo, outra cheia
// dentro de uma caixa de metade da largura — desenham a metade com o
// desenho que já está na tela.
function Estrela({ preenchimento }: { preenchimento: 0 | 0.5 | 1 }) {
  const { cor } = useTema();

  return (
    <View style={{ width: LARGURA, height: ALTURA, justifyContent: "center" }}>
      <Text style={{ fontSize: 26, lineHeight: 30, color: cor.linha }}>★</Text>
      {preenchimento > 0 ? (
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: preenchimento === 1 ? LARGURA : LARGURA / 2,
            overflow: "hidden",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontSize: 26, lineHeight: 30, color: cor.gold }}>★</Text>
        </View>
      ) : null}
    </View>
  );
}

// ---------- meia nota sem meio controle ----------
// A nota da web vai de 0,5 em 0,5. Num toque de polegar não dá para pedir
// que a pessoa acerte metade de um alvo, então cada estrela tem duas metades
// tocáveis, e a altura de 44 pt dá o alvo que a largura não dá. Tocar de
// novo no valor atual limpa a nota — é como se desfaz sem um botão "limpar"
// ocupando a linha.
export function Estrelas({
  nota,
  aoMudar,
}: {
  nota: number | null;
  aoMudar: (nota: number | null) => void;
}) {
  const { cor } = useTema();
  const atual = nota ?? 0;

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel="Nota"
      accessibilityValue={{ min: 0, max: NOTA_MAXIMA, now: atual, text: rotuloDaNota(nota) }}
      style={{ flexDirection: "row", alignItems: "center" }}
    >
      {Array.from({ length: ESTRELAS }, (_, i) => i + 1).map((posicao) => (
        <View key={posicao}>
          <Estrela preenchimento={preenchimentoDe(atual, posicao)} />
          <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, flexDirection: "row" }}>
            {[posicao * 2 - 1, posicao * 2].map((valor) => (
              <Pressable
                key={valor}
                onPress={() => aoMudar(atual === valor ? null : valor)}
                accessibilityRole="button"
                accessibilityLabel={`Dar nota ${valor}`}
                style={{ width: LARGURA / 2, height: ALTURA }}
              />
            ))}
          </View>
        </View>
      ))}
      <Text style={{ marginLeft: espaco.apertado, fontSize: 13, color: cor.muted }}>
        {rotuloDaNota(nota)}
      </Text>
    </View>
  );
}

// A estrela na posição N cobre os pontos 2N-1 e 2N. Regra idêntica à do
// `components/Estrelas.jsx` da web.
export function preenchimentoDe(nota: number, posicao: number): 0 | 0.5 | 1 {
  const cheia = posicao * 2;
  if (nota >= cheia) return 1;
  if (nota >= cheia - 1) return 0.5;
  return 0;
}
