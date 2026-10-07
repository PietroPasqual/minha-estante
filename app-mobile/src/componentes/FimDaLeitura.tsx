import { Pressable, Text, View } from "react-native";

import { TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { diaLocal } from "@/nucleo/datas";
import { linhasDeLeitura, vezesRelida, type LeituraComData } from "@/nucleo/releitura";
import { tipoDe } from "@/nucleo/tipos";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- o Reler ----------
// A saída das duas travas (ADR 0028). O verbo vem do tipo: "Reler" num
// dorama está errado do mesmo jeito que "3ª leitura" — lá é "Rever".
export function BotaoReler({ obra, aoReler }: { obra: Obra; aoReler: () => void }) {
  const { cor } = useTema();
  const t = tipoDe(obra);
  return (
    <Pressable
      onPress={aoReler}
      accessibilityRole="button"
      accessibilityLabel={`${t.reVerbo} ${obra.name} do começo`}
      style={{
        minWidth: 72,
        minHeight: 44,
        justifyContent: "center",
        alignItems: "center",
        paddingHorizontal: espaco.padrao,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.medio,
        backgroundColor: cor.surface,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 13,
          letterSpacing: 0.5,
          textTransform: "uppercase",
          color: cor.ink,
        }}
      >
        ↺ {t.reVerbo}
      </Text>
    </Pressable>
  );
}

// Com o ano: as releituras se espalham por anos, e "06/08" não
// distinguiria a 2ª da 3ª. O dia é o LOCAL, como na web.
const dataCheia = (iso: string) => {
  const [a, m, d] = diaLocal(iso).split("-");
  return `${d}/${m}/${a}`;
};

// ---------- as vezes que leu ----------
// Só aparece para quem releu, como na web (HistoricoModal.jsx): para uma
// obra lida uma vez, a lista seria uma linha que repete o óbvio.
export function VezesQueLeu({
  obra,
  leituras,
}: {
  obra: Obra;
  leituras: readonly LeituraComData[];
}) {
  const { cor } = useTema();
  if (vezesRelida(obra) === 0) return null;
  return (
    <View style={{ gap: espaco.apertado }}>
      <TituloDeSecao>{tipoDe(obra).reTitulo}</TituloDeSecao>
      {linhasDeLeitura(obra, leituras).map((l) => (
        <View
          key={l.n}
          accessible
          style={{
            flexDirection: "row",
            gap: espaco.padrao,
            paddingVertical: espaco.respiro,
            borderBottomWidth: 1,
            borderBottomColor: cor.surface2,
          }}
        >
          <Text
            style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink, minWidth: 92 }}
          >
            {l.rotulo}
          </Text>
          <Text
            style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 18 }}
          >
            {!l.quando
              ? "início não registrado"
              : l.exato
                ? `começou em ${dataCheia(l.quando)}`
                : `começou antes de ${dataCheia(l.quando)}`}
            {l.terminou ? ` · terminou em ${dataCheia(l.terminou)}` : ""}
          </Text>
        </View>
      ))}
    </View>
  );
}
