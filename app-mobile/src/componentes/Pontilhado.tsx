import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Line, Pattern, Rect } from "react-native-svg";

// ---------- o papel pontilhado do site (Passo 16b, ADR 0057) ----------
// O fundo da web é uma grade de pontos quase invisível (`radial-gradient`
// de 1px a cada 16px, na cor da tinta a 5%), e é ela que tira a cara de
// "tela vazia" do escuro. Aqui é um padrão SVG atrás do conteúdo: um
// desenho só, que não recebe toque e não existe para o leitor de tela.
export function Pontilhado({
  cor,
  opacidade,
  passo = 16,
  raio = 1,
}: {
  cor: string;
  opacidade: number;
  passo?: number;
  raio?: number;
}) {
  const id = `pontos-${passo}-${raio}`;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      <Svg width="100%" height="100%">
        <Defs>
          <Pattern id={id} width={passo} height={passo} patternUnits="userSpaceOnUse">
            <Circle cx={passo / 2} cy={passo / 2} r={raio} fill={cor} fillOpacity={opacidade} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

// ---------- o tracejado que separa o rodapé do cartão ----------
// O `border-top: 2px dashed` da web. No Android, a borda tracejada de um
// lado só sai cheia ou some; por isso é uma linha SVG.
export function Tracejado({ cor, opacidade = 0.25 }: { cor: string; opacidade?: number }) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ height: 2 }}
    >
      <Svg width="100%" height={2}>
        <Line
          x1={0}
          y1={1}
          x2="100%"
          y2={1}
          stroke={cor}
          strokeOpacity={opacidade}
          strokeWidth={2}
          strokeDasharray="6 5"
        />
      </Svg>
    </View>
  );
}
