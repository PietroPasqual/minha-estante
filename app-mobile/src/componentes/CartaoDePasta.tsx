import { memo } from "react";
import { Pressable, Text, View } from "react-native";

import { Capa } from "@/componentes/Capa";
import { IconeChevronDir, IconePasta } from "@/componentes/Icones";
import { Cartao } from "@/componentes/Cartao";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { totalLido } from "@/nucleo/pastas";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- a pasta: uma pilha de capas que se abre (Passo 9d, ADR 0030) ----------
// O `Pasta` da web: até três capas em leque, um "+N" para as que o leque
// não mostra, o nome e a conta. O "+N" fica fora do leitor de tela: a
// contagem já está no nome do botão ("Abrir pasta X com 6 obras"), e
// repeti-la faria ouvir "mais 3" solto.
const NO_LEQUE = 3;

function Leque({
  membros,
  largura,
  altura,
  corDoRecorte,
}: {
  membros: Obra[];
  largura: number;
  altura: number;
  corDoRecorte: string;
}) {
  const { cor } = useTema();
  const passo = Math.round(largura * 0.18);
  const mostradas = membros.slice(0, NO_LEQUE);
  const larguraTotal = largura + passo * (mostradas.length - 1);
  const degrau = 2;
  const alturaTotal = altura + degrau * (mostradas.length - 1);
  return (
    <View style={{ width: larguraTotal, height: alturaTotal }}>
      {mostradas.map((m, i) => (
        <View
          key={m.id}
          testID={`capa-do-leque-${i}`}
          style={{
            position: "absolute",
            left: i * passo,
            top: i * degrau,
            zIndex: NO_LEQUE - i,
            borderWidth: borda.padrao,
            borderColor: corDoRecorte,
            borderRadius: raio.medio,
          }}
        >
          <Capa
            url={m.coverUrl}
            nome={m.name}
            largura={largura - borda.padrao * 2}
            altura={altura - borda.padrao * 2}
          />
        </View>
      ))}
      {membros.length > NO_LEQUE ? (
        <View
          testID="mais-do-leque"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{
            position: "absolute",
            right: -4,
            bottom: -4,
            zIndex: NO_LEQUE + 1,
            backgroundColor: cor.ink,
            borderWidth: borda.padrao,
            borderColor: corDoRecorte,
            borderRadius: raio.pequeno,
            paddingHorizontal: 6,
            paddingVertical: 1,
          }}
        >
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 11, color: cor.paper }}>
            +{membros.length - NO_LEQUE}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

function Selo() {
  const { cor } = useTema();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
      <IconePasta tamanho={14} cor={cor.muted} />
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: 11,
          letterSpacing: 0.5,
          textTransform: "uppercase",
          color: cor.muted,
        }}
      >
        Pasta
      </Text>
    </View>
  );
}

const rotuloDaPasta = (serie: string, n: number) => `Abrir pasta ${serie} com ${n} obras`;

// Na lista: uma linha, como o card da obra.
export const CartaoDePasta = memo(function CartaoDePasta({
  serie,
  membros,
  aoAbrir,
  aoSegurar,
}: {
  serie: string;
  membros: Obra[];
  aoAbrir: () => void;
  aoSegurar?: () => void;
}) {
  const { cor } = useTema();
  const lido = totalLido(membros);
  return (
    <Cartao>
      <Pressable
        onPress={aoAbrir}
        onLongPress={aoSegurar}
        accessibilityRole="button"
        accessibilityLabel={rotuloDaPasta(serie, membros.length)}
      >
        {({ pressed }) => (
          <View
            testID="fundo-da-pasta"
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: espaco.padrao,
              padding: espaco.padrao,
              backgroundColor: pressed ? cor.surface2 : "transparent",
            }}
          >
            <Leque membros={membros} largura={44} altura={60} corDoRecorte={cor.surface} />
            <View style={{ flex: 1, gap: 4 }}>
              <Selo />
              <Text
                numberOfLines={2}
                style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
              >
                {serie}
              </Text>
              <Text
                style={{
                  fontFamily: familias.corpo,
                  fontSize: tipografia.meta.tamanho,
                  color: cor.muted,
                }}
              >
                {membros.length} obras{lido ? ` · ${lido}` : ""}
              </Text>
            </View>
            <View
              testID="seta-da-pasta"
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <IconeChevronDir tamanho={18} cor={cor.muted} />
            </View>
          </View>
        )}
      </Pressable>
    </Cartao>
  );
});

// Na grade: o leque ocupa o lugar da capa.
export const PastaDeGrade = memo(function PastaDeGrade({
  serie,
  membros,
  largura,
  aoAbrir,
  aoSegurar,
}: {
  serie: string;
  membros: Obra[];
  largura: number;
  aoAbrir: () => void;
  aoSegurar?: () => void;
}) {
  const { cor } = useTema();
  const visiveis = Math.min(membros.length, NO_LEQUE);
  const capa = Math.round(largura / (1 + 0.18 * (visiveis - 1)));
  return (
    <Pressable
      onPress={aoAbrir}
      onLongPress={aoSegurar}
      accessibilityRole="button"
      accessibilityLabel={rotuloDaPasta(serie, membros.length)}
      style={{ width: largura }}
    >
      {({ pressed }) => (
        <View
          testID="conteudo-da-pasta-de-grade"
          style={{ gap: espaco.respiro, opacity: pressed ? 0.78 : 1 }}
        >
          <View style={{ height: Math.round(largura * 1.5), justifyContent: "center" }}>
            <Leque
              membros={membros}
              largura={capa}
              altura={Math.round(capa * 1.5)}
              corDoRecorte={cor.paper}
            />
          </View>
          <Selo />
          <Text
            numberOfLines={2}
            style={{
              fontFamily: familias.corpoBold,
              fontSize: 13,
              lineHeight: 17,
              color: cor.ink,
              minHeight: 34,
            }}
          >
            {serie}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              fontFamily: familias.corpo,
              fontSize: tipografia.meta.tamanho,
              color: cor.muted,
            }}
          >
            {membros.length} obras
          </Text>
        </View>
      )}
    </Pressable>
  );
});
