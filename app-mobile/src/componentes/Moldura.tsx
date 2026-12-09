import { Text, View, type ViewStyle } from "react-native";

import { Botao } from "@/componentes/Cronometro";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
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
// O `.empty` do site: o rostinho, o título e a frase,
// numa caixa de borda tracejada. A borda tracejada é inteira (os quatro
// lados): a de um lado só é que o Android não desenha (ADR 0057).
//
// O título é o `.big display` de lá (Passo 16y, ADR 0074): Anton em caixa
// alta, e não mais o Space Grotesk. A borda é a tinta a 40%, como no site:
// é moldura, e não controle, e não pede os 3:1 de um botão. O rostinho
// muda com o caso, como lá — o "(・_・?)" de quem procurou e não achou.
export function CaixaVazia({
  titulo,
  texto,
  rosto = "( ・_・)",
  acao,
  outraAcao,
  compacta = false,
}: {
  titulo: string;
  texto: string;
  rosto?: string;
  acao?: { rotulo: string; aoTocar: () => void; principal?: boolean };
  // O segundo caminho, ao lado do primeiro (a estante vazia: adicionar à
  // mão OU escolher entre as populares).
  outraAcao?: { rotulo: string; aoTocar: () => void };
  compacta?: boolean;
}) {
  const { cor } = useTema();
  const letraDoTitulo = compacta ? tipografia.titulo : tipografia.secao;
  return (
    <View
      testID="caixa-vazia"
      style={{
        alignItems: "center",
        gap: espaco.apertado,
        borderWidth: borda.padrao,
        borderStyle: "dashed",
        borderColor: tom(cor.ink, 0.4),
        borderRadius: raio.grande,
        paddingVertical: compacta ? espaco.folgado : espaco.bloco,
        paddingHorizontal: compacta ? espaco.folgado : espaco.secao,
      }}
    >
      {compacta ? null : (
        <Text
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ fontFamily: familias.corpoBold, fontSize: 26, color: tom(cor.ink, 0.65) }}
        >
          {rosto}
        </Text>
      )}
      <Text
        accessibilityRole="header"
        style={{
          fontFamily: letraDoTitulo.familia,
          fontSize: letraDoTitulo.tamanho,
          lineHeight: letraDoTitulo.entrelinha,
          textAlign: "center",
          color: cor.ink,
        }}
      >
        {titulo}
      </Text>
      {/* A frase no Archivo do resto do app: sem a família, ela saía na
          letra do sistema, a única da caixa. */}
      <Text
        style={{
          fontFamily: tipografia.corpo.familia,
          fontSize: compacta ? 14 : tipografia.corpo.tamanho,
          lineHeight: compacta ? 20 : tipografia.corpo.entrelinha,
          textAlign: "center",
          color: cor.muted,
        }}
      >
        {texto}
      </Text>
      {acao || outraAcao ? (
        <View
          style={{
            marginTop: espaco.apertado,
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "center",
            gap: espaco.apertado,
          }}
        >
          {acao ? (
            <Botao rotulo={acao.rotulo} principal={acao.principal} aoTocar={acao.aoTocar} />
          ) : null}
          {outraAcao ? <Botao rotulo={outraAcao.rotulo} aoTocar={outraAcao.aoTocar} /> : null}
        </View>
      ) : null}
    </View>
  );
}
