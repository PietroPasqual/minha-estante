import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { IconeChevronBaixo, IconeChevronCima } from "@/componentes/Icones";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, espaco, familias, raio } from "@/design/tokens";

// ---------- o cartão do Perfil (Passo 16e, ADR 0060; ADR 0062) ----------
// Os blocos do `.perfil-card` do site, no cartão do Steely: o nome do
// bloco em rótulo miúdo, o título e o botão de recolher no canto.
//
// O nome do recolher diz QUAL cartão: cinco botões "Recolher" seguidos não
// diriam nada a quem ouve a tela. Recolhido, o corpo sai da árvore.
export function CartaoDoPerfil({
  alca,
  titulo,
  identidade = false,
  recolhivel = true,
  children,
}: {
  alca: string;
  titulo?: string;
  identidade?: boolean;
  recolhivel?: boolean;
  children: React.ReactNode;
}) {
  const { cor } = useTema();
  const [recolhido, setRecolhido] = useState(false);

  // ---------- o cartão do Perfil é o do Steely (ADR 0062) ----------
  // A alça vermelha torta e a sombra deslocada saíram. O nome do cartão
  // virou o rótulo miúdo em caixa alta (o `.group` do protótipo), em cima
  // do título; os cartões de identidade (o leitor, a sequência, o título)
  // levam a borda no tom do destaque — a hierarquia que antes era a régua.
  return (
    <View
      style={{
        borderWidth: borda.padrao,
        borderColor: identidade ? tom(cor.red, 0.35) : cor.ink,
        borderRadius: raio.grande,
        backgroundColor: cor.surface,
        padding: 18,
        gap: espaco.padrao,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            accessibilityElementsHidden={Boolean(titulo)}
            importantForAccessibility={titulo ? "no-hide-descendants" : "auto"}
            accessibilityRole={titulo ? undefined : "header"}
            style={{
              fontFamily: familias.corpoBold,
              fontSize: 11,
              lineHeight: 14,
              letterSpacing: 0.6,
              textTransform: "uppercase",
              color: identidade ? cor.red : cor.muted,
            }}
          >
            {alca}
          </Text>
          {titulo ? (
            <Text
              accessibilityRole="header"
              style={{ fontFamily: familias.display, fontSize: 20, lineHeight: 26, color: cor.ink }}
            >
              {titulo}
            </Text>
          ) : null}
        </View>
        {recolhivel ? (
          <Pressable
            onPress={() => setRecolhido((r) => !r)}
            accessibilityRole="button"
            accessibilityLabel={`${recolhido ? "Mostrar" : "Recolher"} ${alca}`}
            accessibilityState={{ expanded: !recolhido }}
            // o desenho é de 40, como o do site; o toque, de 48
            hitSlop={4}
            style={{
              width: 40,
              height: 40,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.medio,
            }}
          >
            {recolhido ? <IconeChevronBaixo tamanho={18} /> : <IconeChevronCima tamanho={18} />}
          </Pressable>
        ) : null}
      </View>
      {recolhido ? null : children}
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
  // O controle segmentado: a trilha da superfície e o lado aceso cheio de
  // vermelho, como o chip ligado do Steely.
  const aba = (id: "perfil" | "config", rotulo: string, rota: "/perfil" | "/conta") => {
    const ligada = ativa === id;
    return (
      <Pressable
        onPress={() => (ligada ? undefined : router.replace(rota))}
        accessibilityRole="tab"
        accessibilityLabel={rotulo}
        accessibilityState={{ selected: ligada }}
        // a trilha em volta (o respiro e a borda) completa os 48 do toque
        hitSlop={{ top: 4, bottom: 4 }}
        style={{
          flex: 1,
          minHeight: 40,
          justifyContent: "center",
          alignItems: "center",
          borderRadius: raio.pequeno,
          backgroundColor: ligada ? cor.red : "transparent",
        }}
      >
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            fontFamily: familias.corpoBold,
            fontSize: 14,
            color: ligada ? cor.sobreRed : cor.muted,
          }}
        >
          {rotulo}
        </Text>
      </Pressable>
    );
  };
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        gap: espaco.respiro,
        padding: espaco.respiro,
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.medio,
        backgroundColor: cor.surface,
      }}
    >
      {aba("perfil", "Perfil", "/perfil")}
      {aba("config", "Configurações", "/conta")}
    </View>
  );
}

// ---------- as peças miúdas ----------
// A caixinha do topo ("Entrou", "Amigos"…): o rótulo pequeno em cima do
// valor, no fundo um tom acima do cartão.
export function CaixaDeAtividade({ rotulo, valor }: { rotulo: string; valor: string }) {
  const { cor } = useTema();
  return (
    <View
      accessible
      accessibilityLabel={`${rotulo}: ${valor}`}
      style={{
        flexBasis: "47%",
        flexGrow: 1,
        borderRadius: raio.medio,
        backgroundColor: cor.surface2,
        paddingVertical: espaco.apertado,
        paddingHorizontal: espaco.padrao,
        gap: 3,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: 11,
          letterSpacing: 0.6,
          textTransform: "uppercase",
          color: cor.muted,
        }}
      >
        {rotulo}
      </Text>
      <Text style={{ fontFamily: familias.corpo, fontSize: 13, fontWeight: "700", color: cor.ink }}>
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
        borderRadius: raio.medio,
        backgroundColor: cor.surface2,
        paddingVertical: espaco.padrao,
        paddingHorizontal: 6,
        gap: 4,
      }}
    >
      <Text style={{ fontFamily: familias.display, fontSize: 22, color: cor.ink }}>{valor}</Text>
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: 11,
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
        borderColor: cor.ink,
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

// O botão cheio do pé dos cartões ("Ver estatísticas detalhadas"): o
// `.btn.primary` do Steely.
export function BotaoDoCartao({ rotulo, aoTocar }: { rotulo: string; aoTocar: () => void }) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      style={({ pressed }) => ({
        minHeight: 48,
        justifyContent: "center",
        alignItems: "center",
        borderRadius: raio.medio,
        backgroundColor: cor.red,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.sobreRed }}>
        {rotulo}
      </Text>
    </Pressable>
  );
}
