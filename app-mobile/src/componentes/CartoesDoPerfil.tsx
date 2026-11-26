import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View, type ViewStyle } from "react-native";

import { IconeChevronBaixo, IconeChevronCima } from "@/componentes/Icones";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio } from "@/design/tokens";

// ---------- o cartão do Perfil do site (Passo 16e, ADR 0060) ----------
// O `.perfil-card` com a alça: a etiqueta vermelha pendurada para fora da
// borda de cima, inclinada (a `alt` vai do outro lado e inclina para o
// outro), o título na letra de cartaz com a sombra vermelha, e o botão de
// recolher no canto. Os cartões de "quem a pessoa é" (o topo, a sequência,
// o título) têm a borda mais grossa e a régua vermelha em cima; os do
// acervo, não — a régua é a hierarquia da tela.
//
// O nome do recolher diz QUAL cartão: cinco botões "Recolher" seguidos não
// diriam nada a quem ouve a tela. Recolhido, o corpo sai da árvore.
export function CartaoDoPerfil({
  alca,
  alcaAlt = false,
  titulo,
  identidade = false,
  recolhivel = true,
  children,
}: {
  alca: string;
  alcaAlt?: boolean;
  titulo?: string;
  identidade?: boolean;
  recolhivel?: boolean;
  children: React.ReactNode;
}) {
  const { cor } = useTema();
  const [recolhido, setRecolhido] = useState(false);
  const deslocamento = identidade ? 6 : 5;
  const espessura = identidade ? 3 : 2.5;

  return (
    <View style={{ marginTop: 14, marginRight: deslocamento, marginBottom: deslocamento }}>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: deslocamento,
          left: deslocamento,
          right: -deslocamento,
          bottom: -deslocamento,
          borderRadius: raio.grande,
          backgroundColor: cor.ink,
        }}
      />
      <View
        style={{
          borderWidth: espessura,
          borderColor: cor.ink,
          borderRadius: raio.grande,
          backgroundColor: cor.surface,
          paddingTop: identidade ? 26 : 22,
          paddingHorizontal: 18,
          paddingBottom: 18,
          gap: espaco.padrao,
        }}
      >
        {identidade ? (
          <View
            testID="regua-do-cartao"
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              right: 0,
              height: 5,
              borderTopLeftRadius: raio.grande - espessura,
              borderTopRightRadius: raio.grande - espessura,
              backgroundColor: cor.red,
            }}
          />
        ) : null}
        {titulo || recolhivel ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
            {titulo ? (
              <Text
                accessibilityRole="header"
                style={{
                  flex: 1,
                  fontFamily: familias.display,
                  fontSize: 21,
                  lineHeight: 26,
                  letterSpacing: 0.4,
                  textTransform: "uppercase",
                  color: cor.ink,
                  textShadowColor: cor.red,
                  textShadowOffset: { width: 2, height: 2 },
                  textShadowRadius: 0,
                }}
              >
                {titulo}
              </Text>
            ) : (
              <View style={{ flex: 1 }} />
            )}
            {recolhivel ? (
              <Pressable
                onPress={() => setRecolhido((r) => !r)}
                accessibilityRole="button"
                accessibilityLabel={`${recolhido ? "Mostrar" : "Recolher"} ${alca}`}
                accessibilityState={{ expanded: !recolhido }}
                style={{
                  width: 44,
                  height: 44,
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: borda.padrao,
                  borderColor: cor.linha,
                  borderRadius: raio.medio,
                }}
              >
                {recolhido ? <IconeChevronBaixo tamanho={18} /> : <IconeChevronCima tamanho={18} />}
              </Pressable>
            ) : null}
          </View>
        ) : null}
        {recolhido ? null : children}
      </View>
      {/* A alça vem por último para ficar por cima da borda. */}
      <Alca texto={alca} alt={alcaAlt} />
    </View>
  );
}

function Alca({ texto, alt }: { texto: string; alt: boolean }) {
  const { cor } = useTema();
  const lado: ViewStyle = alt ? { right: 20 } : { left: 20 };
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={{
        position: "absolute",
        top: -15,
        ...lado,
        transform: [{ rotate: alt ? "2.5deg" : "-3deg" }],
      }}
    >
      <View
        style={{
          position: "absolute",
          top: 2,
          left: 2,
          right: -2,
          bottom: -2,
          borderRadius: 4,
          backgroundColor: cor.ink,
        }}
      />
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 11,
          letterSpacing: 1,
          textTransform: "uppercase",
          color: cor.sobreRed,
          backgroundColor: cor.red,
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: 4,
          paddingHorizontal: 10,
          paddingVertical: 5,
          overflow: "hidden",
        }}
      >
        {texto}
      </Text>
    </View>
  );
}

// ---------- "Perfil | Configurações" (Passo 16e, ADR 0060) ----------
// As duas abas do alto do Perfil do site. Aqui são duas telas, e trocar
// SUBSTITUI uma pela outra: ir e voltar entre elas não empilha nada, e o
// "voltar" do topo continua levando para a aba de onde a pessoa veio.
export function AbasDoPerfil({ ativa }: { ativa: "perfil" | "config" }) {
  const { cor } = useTema();
  const router = useRouter();
  const aba = (id: "perfil" | "config", rotulo: string, rota: "/perfil" | "/conta") => {
    const ligada = ativa === id;
    return (
      <Pressable
        onPress={() => (ligada ? undefined : router.replace(rota))}
        accessibilityRole="tab"
        accessibilityLabel={rotulo}
        accessibilityState={{ selected: ligada }}
        style={{ flex: 1, marginRight: 3, marginBottom: 3 }}
      >
        {ligada ? (
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 3,
              left: 3,
              right: -3,
              bottom: -3,
              borderRadius: raio.pilula,
              backgroundColor: cor.ink,
            }}
          />
        ) : null}
        <View
          style={{
            minHeight: 46,
            justifyContent: "center",
            alignItems: "center",
            borderWidth: 2.5,
            borderColor: cor.ink,
            borderRadius: raio.pilula,
            backgroundColor: ligada ? cor.red : cor.surface,
          }}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={{
              fontFamily: familias.corpoExtrabold,
              fontSize: 13,
              letterSpacing: 0.4,
              textTransform: "uppercase",
              color: ligada ? cor.sobreRed : cor.ink,
            }}
          >
            {rotulo}
          </Text>
        </View>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: espaco.apertado }}>
      {aba("perfil", "Perfil", "/perfil")}
      {aba("config", "Configurações", "/conta")}
    </View>
  );
}

// ---------- as peças miúdas ----------
// A caixinha tracejada do topo ("Entrou", "Amigos"…): o rótulo pequeno e o
// valor na letra de máquina.
export function CaixaDeAtividade({ rotulo, valor }: { rotulo: string; valor: string }) {
  const { cor } = useTema();
  return (
    <View
      accessible
      accessibilityLabel={`${rotulo}: ${valor}`}
      style={{
        flexBasis: "47%",
        flexGrow: 1,
        borderWidth: 1.5,
        borderStyle: "dashed",
        borderColor: cor.muted,
        borderRadius: raio.medio,
        paddingVertical: 7,
        paddingHorizontal: 10,
        gap: 3,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 10,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          color: cor.muted,
        }}
      >
        {rotulo}
      </Text>
      <Text style={{ fontFamily: familias.mono, fontSize: 13, fontWeight: "700", color: cor.ink }}>
        {valor}
      </Text>
    </View>
  );
}

// A caixa de número do cartão de estatísticas ("Total", "Nota média").
export function CaixaDeNumero({ rotulo, valor }: { rotulo: string; valor: string }) {
  const { cor } = useTema();
  return (
    <View
      accessible
      accessibilityLabel={`${rotulo}: ${valor}`}
      style={{
        flex: 1,
        alignItems: "center",
        borderWidth: 1.5,
        borderColor: cor.linha,
        borderRadius: raio.medio,
        paddingVertical: 10,
        paddingHorizontal: 6,
        gap: 4,
      }}
    >
      <Text style={{ fontFamily: familias.mono, fontSize: 21, color: cor.ink }}>{valor}</Text>
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 9.5,
          letterSpacing: 0.4,
          textTransform: "uppercase",
          color: cor.muted,
        }}
      >
        {rotulo}
      </Text>
    </View>
  );
}

// O `.perfil-empty` do site: a frase do bloco vazio numa caixa tracejada.
export function VazioDoPerfil({ children }: { children: string }) {
  const { cor } = useTema();
  return (
    <View
      style={{
        borderWidth: borda.padrao,
        borderStyle: "dashed",
        borderColor: cor.linha,
        borderRadius: raio.medio,
        paddingVertical: 18,
        paddingHorizontal: 14,
      }}
    >
      <Text style={{ fontSize: 13, lineHeight: 19, textAlign: "center", color: cor.muted }}>
        {children}
      </Text>
    </View>
  );
}

// O botão cheio do pé dos cartões ("Ver estatísticas detalhadas").
export function BotaoDoCartao({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={{ marginRight: 3, marginBottom: 3 }}
    >
      {({ pressed }) => (
        <View>
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              top: 3,
              left: 3,
              right: -3,
              bottom: -3,
              borderRadius: raio.medio,
              backgroundColor: cor.ink,
            }}
          />
          <View
            style={{
              minHeight: 46,
              justifyContent: "center",
              alignItems: "center",
              borderWidth: 2.5,
              borderColor: cor.ink,
              borderRadius: raio.medio,
              backgroundColor: cor.red,
              transform: pressed ? [{ translateX: 2 }, { translateY: 2 }] : undefined,
            }}
          >
            <Text
              style={{
                fontFamily: familias.corpoExtrabold,
                fontSize: 12.5,
                letterSpacing: 0.5,
                textTransform: "uppercase",
                color: cor.sobreRed,
              }}
            >
              {rotulo}
            </Text>
          </View>
        </View>
      )}
    </Pressable>
  );
}
