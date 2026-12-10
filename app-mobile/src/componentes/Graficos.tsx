import { Pressable, Text, View } from "react-native";

import { useTema } from "@/design/tema";
import { borda, espaco, familias } from "@/design/tokens";
import type { DiaDoMapa } from "@/nucleo/streak";

// ---------- os gráficos da tela de Estatísticas (Passo 12a, ADR 0037) ----------
// Feitos de `View`, sem biblioteca de gráfico: são barras e quadrados, e uma
// dependência nova para isso não passaria na regra 10. O leitor de tela não
// enxerga altura de barra, então cada gráfico é UM elemento acessível com
// os números ditos por extenso.
export type Barra = { chave: string | number; rotulo: string; valor: number; destaque?: boolean };

export function GraficoDeBarras({
  barras,
  titulo,
  formatar = (v) => String(v),
  piso = 6,
  aoEscolher,
  dicaDoToque,
}: {
  barras: readonly Barra[];
  titulo: string;
  formatar?: (v: number) => string;
  // A altura mínima, em %, de uma barra que não é zero: sem ela, 1 contra
  // 900 vira nada e a barra some, dizendo "não li" onde a pessoa leu.
  piso?: number;
  // Com ele, cada barra com valor vira botão (o gráfico deixa de ser um
  // elemento só para o leitor de tela). `dicaDoToque` diz onde ele leva.
  aoEscolher?: (barra: Barra) => void;
  dicaDoToque?: string;
}) {
  const { cor } = useTema();
  const maximo = barras.reduce((m, b) => Math.max(m, Number(b.valor) || 0), 0) || 1;
  const falado = barras.map((b) => `${b.rotulo}: ${formatar(Number(b.valor) || 0)}`).join("; ");

  return (
    <View
      accessible={!aoEscolher}
      accessibilityLabel={aoEscolher ? titulo : `${titulo}. ${falado}.`}
      style={{ gap: 4 }}
    >
      <View
        testID="base-das-barras"
        style={{
          flexDirection: "row",
          alignItems: "flex-end",
          height: 120,
          gap: 4,
          borderBottomWidth: borda.fina,
          borderBottomColor: cor.ink,
        }}
      >
        {barras.map((b) => {
          const v = Number(b.valor) || 0;
          return (
            <Pressable
              key={b.chave}
              disabled={!aoEscolher || v <= 0}
              onPress={() => aoEscolher?.(b)}
              accessibilityRole={aoEscolher && v > 0 ? "button" : undefined}
              accessibilityLabel={aoEscolher && v > 0 ? `${b.rotulo}: ${formatar(v)}` : undefined}
              accessibilityHint={aoEscolher && v > 0 ? dicaDoToque : undefined}
              accessible={Boolean(aoEscolher) && v > 0}
              style={{ flex: 1, height: "100%", justifyContent: "flex-end" }}
            >
              {({ pressed }) => (
                <View
                  style={{
                    flex: 1,
                    justifyContent: "flex-end",
                    opacity: aoEscolher && v > 0 && pressed ? 0.6 : 1,
                  }}
                >
                  {/* O zero fica sem número e sem barra: um "0" pendurado em
                  cada coluna vazia é ruído, e a ausência já diz o que houve. */}
                  {v > 0 ? (
                    <>
                      <Text
                        numberOfLines={1}
                        style={{
                          textAlign: "center",
                          fontFamily: b.destaque ? familias.corpoBold : familias.corpo,
                          fontSize: 11,
                          color: b.destaque ? cor.red : cor.muted,
                        }}
                      >
                        {formatar(v)}
                      </Text>
                      <View
                        testID={`barra-${b.chave}`}
                        style={{
                          height: `${Math.max(piso, (v / maximo) * 85)}%`,
                          // fina de propósito: o gráfico é miúdo, e a borda do site (2) o encheria (ADR 0066).
                          // Mas na tinta, como o `.bar` do site: na `linha`, com a `surface2` dentro,
                          // a barra que não é destaque quase sumia nos dois temas.
                          borderWidth: 1,
                          borderColor: b.destaque ? cor.red : cor.ink,
                          borderRadius: 3,
                          backgroundColor: b.destaque ? cor.red : cor.surface,
                        }}
                      />
                    </>
                  ) : null}
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: "row", gap: 4 }}>
        {barras.map((b) => (
          <Text
            key={b.chave}
            numberOfLines={1}
            style={{
              flex: 1,
              textAlign: "center",
              fontFamily: familias.corpo,
              fontSize: 11,
              color: cor.muted,
            }}
          >
            {b.rotulo}
          </Text>
        ))}
      </View>
    </View>
  );
}

const MESES_CURTOS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
] as const;

export function rotulosDeMes(semanas: readonly (readonly DiaDoMapa[])[]): (string | null)[] {
  return semanas.map((semana) => {
    const primeiro = semana[0]?.dia ?? "";
    const mes = Number(primeiro.slice(5, 7));
    const dia = Number(primeiro.slice(8, 10));
    return dia >= 1 && dia <= 7 ? (MESES_CURTOS[mes - 1] ?? null) : null;
  });
}

// ---------- o mapa de calor ----------
// Uma coluna por semana, um quadrado por dia; o nível (0 a 4) é calculado
// sobre o próprio histórico da pessoa, pelo `mapaDeCalor`.
export function MapaDeCalor({ dias }: { dias: readonly DiaDoMapa[] }) {
  const { cor } = useTema();
  const semanas: DiaDoMapa[][] = [];
  for (let i = 0; i < dias.length; i += 7) semanas.push(dias.slice(i, i + 7));
  const rotulos = rotulosDeMes(semanas);
  const trechos: { rotulo: string | null; colunas: number }[] = [];
  rotulos.forEach((rotulo, i) => {
    if (i === 0 || rotulo) trechos.push({ rotulo, colunas: 1 });
    else trechos[trechos.length - 1]!.colunas += 1;
  });
  const hoje = dias[dias.length - 1]?.dia;
  const comLeitura = dias.filter((d) => d.total > 0).length;
  const maior = dias.reduce((m, d) => Math.max(m, d.total), 0);
  const fundo = (nivel: number) =>
    nivel === 0
      ? { backgroundColor: cor.surface2 }
      : { backgroundColor: cor.green, opacity: 0.25 + nivel * 0.1875 };

  return (
    <View
      accessible
      accessibilityLabel={
        comLeitura
          ? `Mapa dos últimos ${dias.length} dias: ${comLeitura} ${comLeitura === 1 ? "dia" : "dias"} com leitura, e o maior teve ${maior}.`
          : `Mapa dos últimos ${dias.length} dias: nenhum dia com leitura.`
      }
      style={{ gap: espaco.respiro }}
    >
      {rotulos.some(Boolean) ? (
        <View style={{ flexDirection: "row" }}>
          {trechos.map((t, i) => (
            <Text
              key={i}
              numberOfLines={1}
              style={{
                ...(i === trechos.length - 1 && t.colunas < 4
                  ? { flexShrink: 0, textAlign: "right" as const }
                  : { flex: t.colunas }),
                fontFamily: familias.corpo,
                fontSize: 11,
                color: cor.muted,
              }}
            >
              {t.rotulo ?? ""}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={{ flexDirection: "row", gap: 2 }}>
        {semanas.map((semana) => (
          <View key={semana[0]?.dia} style={{ flex: 1, gap: 2 }}>
            {semana.map((d) =>
              d.dia === hoje ? (
                <View
                  key={d.dia}
                  testID="mapa-hoje"
                  style={{
                    aspectRatio: 1,
                    borderRadius: 2,
                    borderWidth: borda.fina,
                    borderColor: cor.ink,
                    overflow: "hidden",
                  }}
                >
                  <View style={{ flex: 1, ...fundo(d.nivel) }} />
                </View>
              ) : (
                <View
                  key={d.dia}
                  style={{
                    aspectRatio: 1,
                    borderRadius: 2,
                    borderWidth: d.nivel === 4 ? 1 : 0,
                    borderColor: cor.linha,
                    ...fundo(d.nivel),
                  }}
                />
              )
            )}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Text style={{ fontFamily: familias.corpo, fontSize: 11, color: cor.muted }}>menos</Text>
        {[0, 1, 2, 3, 4].map((n) => (
          <View
            key={n}
            style={{
              width: 10,
              height: 10,
              borderRadius: 2,
              ...fundo(n),
            }}
          />
        ))}
        <Text style={{ fontFamily: familias.corpo, fontSize: 11, color: cor.muted }}>mais</Text>
      </View>
    </View>
  );
}
