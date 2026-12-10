import { Children, Fragment, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import { Cartao } from "@/componentes/Cartao";
import {
  IconeChevronBaixo,
  IconeChevronCima,
  IconeChevronDir,
  type PropsDeIcone,
} from "@/componentes/Icones";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";

// ---------- a lista agrupada do Steely (ADR 0062) ----------
// O "Meu perfil" do protótipo: as linhas de um assunto num cartão só,
// separadas pela linha fina — e não uma caixa por linha, que fazia a tela
// das Configurações parecer uma pilha de botões soltos.
export function GrupoDeLinhas({ children }: { children: ReactNode }) {
  const { cor } = useTema();
  const linhas = Children.toArray(children).filter(Boolean);
  return (
    <Cartao arredondamento={raio.grande}>
      {linhas.map((linha, i) => (
        <Fragment key={i}>
          {i > 0 ? (
            <View
              testID="divisor-do-grupo"
              style={{ height: borda.fina, backgroundColor: cor.linha, marginLeft: 68 }}
            />
          ) : null}
          {linha}
        </Fragment>
      ))}
    </Cartao>
  );
}

// O quadro do ícone: o canto médio (ADR 0065) e o tom da cor por trás do traço. O
// ícone é desenho (3:1): as cores de status, cheias sobre o próprio tom,
// passam disso; o dourado não passa no claro, e quem quer dourado usa a
// `badgeRatingInk` (o contraste.test confere as duas).
export function QuadroDeIcone({
  icone: Icone,
  cor: tinta,
  tamanho = 40,
}: {
  icone: (props: PropsDeIcone) => React.ReactElement;
  cor?: string;
  tamanho?: number;
}) {
  const { cor } = useTema();
  return (
    <View
      style={{
        width: tamanho,
        height: tamanho,
        borderRadius: raio.medio,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: tinta ? tom(tinta, 0.16) : cor.surface2,
      }}
    >
      <Icone tamanho={Math.round(tamanho / 2)} cor={tinta ?? cor.ink} />
    </View>
  );
}

// A linha: o quadro do ícone, o nome, a frase curta embaixo e a seta. O
// nome acessível é só o rótulo, e o leitor de tela não lê o que está
// dentro: o que a linha faz vai na dica, que ele lê depois — por isso a
// dica é obrigatória, e uma linha nova não perde a frase sem ninguém ver.
// O ícone e a seta são desenho.
export function LinhaDeMenu({
  rotulo,
  detalhe,
  dica,
  icone,
  corDoIcone,
  aoTocar,
  papel = "button",
}: {
  rotulo: string;
  detalhe?: string;
  dica: string;
  icone: (props: PropsDeIcone) => React.ReactElement;
  corDoIcone?: string;
  aoTocar: () => void;
  // "link" quando a linha sai do app (os documentos do Sobre abrem no
  // navegador): o leitor de tela avisa que é um endereço, não uma tela.
  papel?: "button" | "link";
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole={papel}
      accessibilityLabel={rotulo}
      accessibilityHint={dica}
      style={({ pressed }) => ({
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingVertical: espaco.padrao,
        paddingHorizontal: 14,
        backgroundColor: pressed ? cor.surface2 : "transparent",
      })}
    >
      <QuadroDeIcone icone={icone} cor={corDoIcone} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 16, color: cor.ink }}>
          {rotulo}
        </Text>
        {detalhe ? (
          <Text
            style={{
              fontFamily: familias.corpo,
              fontSize: tipografia.meta.tamanho,
              lineHeight: tipografia.meta.entrelinha,
              color: cor.muted,
            }}
          >
            {detalhe}
          </Text>
        ) : null}
      </View>
      <IconeChevronDir tamanho={18} cor={cor.muted} />
    </Pressable>
  );
}

// ---------- a categoria que abre (Passo 16n, ADR 0068) ----------
// As Configurações do site são um índice: cada categoria diz em uma linha
// o que tem dentro, e só abre quando tocada. Aqui é o mesmo, no cartão da
// lista agrupada: fechada, a tela inteira cabe numa olhada.
export function CategoriaDeConfig({
  titulo,
  resumo,
  icone,
  corDoIcone,
  aberta,
  aoAlternar,
  children,
}: {
  titulo: string;
  resumo: string;
  icone: (props: PropsDeIcone) => React.ReactElement;
  corDoIcone?: string;
  aberta: boolean;
  aoAlternar: () => void;
  children: ReactNode;
}) {
  const { cor } = useTema();
  const linhas = Children.toArray(children).filter(Boolean);
  return (
    <Cartao arredondamento={raio.grande} cor={aberta ? cor.ink : undefined} discreto={!aberta}>
      <Pressable
        onPress={aoAlternar}
        accessibilityRole="button"
        accessibilityLabel={titulo}
        accessibilityHint={resumo}
        accessibilityState={{ expanded: aberta }}
        style={{ minHeight: 68 }}
      >
        {({ pressed }) => (
          <View
            testID={`cabecalho-de-${titulo}`}
            style={{
              flex: 1,
              minHeight: 68,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              paddingVertical: espaco.padrao,
              paddingHorizontal: 14,
              backgroundColor: pressed ? cor.surface2 : aberta ? tom(cor.ink, 0.04) : "transparent",
            }}
          >
            <QuadroDeIcone icone={icone} cor={corDoIcone} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: familias.corpoBold, fontSize: 16, color: cor.ink }}>
                {titulo}
              </Text>
              <Text
                numberOfLines={aberta ? undefined : 2}
                style={{
                  fontFamily: familias.corpo,
                  fontSize: tipografia.meta.tamanho,
                  lineHeight: tipografia.meta.entrelinha,
                  color: cor.muted,
                }}
              >
                {resumo}
              </Text>
            </View>
            {aberta ? (
              <IconeChevronCima tamanho={18} cor={cor.muted} />
            ) : (
              <IconeChevronBaixo tamanho={18} cor={cor.muted} />
            )}
          </View>
        )}
      </Pressable>
      {aberta ? (
        <View style={{ borderTopWidth: borda.padrao, borderTopColor: cor.linha }}>
          {linhas.map((linha, i) => (
            <Fragment key={i}>
              {i > 0 ? (
                <View
                  testID="divisor-da-categoria"
                  style={{ height: borda.fina, backgroundColor: cor.linha, marginLeft: 68 }}
                />
              ) : null}
              {linha}
            </Fragment>
          ))}
        </View>
      ) : null}
    </Cartao>
  );
}
