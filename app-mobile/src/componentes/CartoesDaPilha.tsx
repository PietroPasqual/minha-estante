import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { Capa } from "@/componentes/Capa";
import { IconeChevronDir, IconeRelogio, IconeTV } from "@/componentes/Icones";
import { Cartao } from "@/componentes/Cartao";
import { QuadroDeIcone } from "@/componentes/Lista";
import { Lombada } from "@/componentes/Lombada";
import { TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import type { Sessao } from "@/nucleo/sessaoLeitura";
import type { Obra } from "@/recursos/estante/repositorio";
import { relogioAnda, resumoDaSessao, type ResumoDaSessao } from "@/recursos/sessao/resumo";

// ---------- a sessão em andamento, a um toque ----------
// O aceite do Passo 8: abrir o app e voltar a ler em no máximo dois toques.
// A Pilha é a primeira tela; este card é o toque.
export function CartaoDaSessao({
  obra,
  resumo: resumoExterno,
  sessao,
  ativa = true,
  aoAbrir,
}: {
  obra: string | null;
  resumo?: ResumoDaSessao;
  sessao?: Sessao;
  ativa?: boolean;
  aoAbrir: () => void;
}) {
  const { cor } = useTema();
  const [agora, setAgora] = useState(() => Date.now());

  // Só tiquetaqueia com algum número andando (ver `relogioAnda`). Parado,
  // o `agora` do último tique pode ser de antes da pausa (pausada na aba
  // Ler, com a Pilha fora de foco): o relógio congela no instante da
  // pausa, que é o que ele mostraria com o tique ligado.
  const anda = ativa && relogioAnda(sessao);
  useEffect(() => {
    if (!anda) return undefined;
    const tique = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(tique);
  }, [anda]);

  const pausadaEm = sessao?.pausadaSessaoEm ?? null;
  const instante = !anda && pausadaEm !== null ? Math.max(agora, pausadaEm) : agora;
  const resumo = resumoExterno ?? (sessao ? resumoDaSessao(sessao, instante) : null);
  if (!resumo) return null;

  // Sem cronômetro, o relógio da sessão no lugar: o mesmo número que a
  // aba Ler mostra no topo.
  const tempo = resumo.restante
    ? `${resumo.cronometro}: ${resumo.restante}${resumo.pausado ? " (pausado)" : ""}`
    : resumo.relogio
      ? `Tempo de sessão: ${resumo.relogio}`
      : null;
  const parado = Boolean(
    (resumo.restante && resumo.pausado) || (!resumo.restante && !resumo.lendo)
  );

  return (
    // ---------- a sessão aberta é o aviso do Steely (ADR 0062) ----------
    // O `.banner` do protótipo: o tom suave do destaque, a borda dele, o
    // quadro do ícone e a seta. É a única coisa da Pilha que está
    // acontecendo agora — e ela se destaca sem precisar de outra caixa.
    <Cartao
      cor={tom(cor.red, 0.3)}
      arredondamento={raio.grande}
      style={{ backgroundColor: tom(cor.red, 0.08) }}
    >
      <Pressable
        onPress={aoAbrir}
        accessibilityRole="button"
        accessibilityLabel={[
          "Sessão de leitura",
          obra,
          resumo.estado,
          tempo,
          "Toque para voltar a ler",
        ]
          .filter(Boolean)
          .join(". ")}
      >
        {({ pressed }) => (
          <View
            testID="conteudo-da-sessao"
            style={{
              paddingVertical: 14,
              paddingHorizontal: espaco.folgado,
              flexDirection: "row",
              alignItems: "center",
              gap: espaco.padrao,
              opacity: pressed ? 0.82 : 1,
            }}
          >
            <View testID="quadro-da-sessao">
              <QuadroDeIcone icone={IconeRelogio} cor={parado ? undefined : cor.red} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={{
                  fontFamily: familias.corpoBold,
                  fontSize: tipografia.meta.tamanho,
                  color: cor.muted,
                }}
              >
                {resumo.estado}
              </Text>
              <Text
                numberOfLines={1}
                style={{ fontFamily: familias.corpoBold, fontSize: 16, color: cor.ink }}
              >
                {obra ?? "Sessão só com o cronômetro"}
              </Text>
            </View>
            {resumo.restante || resumo.relogio ? (
              <Text
                style={{
                  fontFamily: familias.contador,
                  fontSize: 24,
                  // O regressivo pausado e o relógio da sessão parada ficam
                  // apagados: os dois estão de pé, e não correndo.
                  color: parado ? cor.muted : cor.ink,
                  fontVariant: ["tabular-nums"],
                }}
              >
                {resumo.restante ?? resumo.relogio}
              </Text>
            ) : null}
            <IconeChevronDir tamanho={20} cor={cor.red} />
          </View>
        )}
      </Pressable>
    </Cartao>
  );
}

// ---------- o primeiro uso ensina o primeiro gesto ----------
// Estante vazia e nenhuma sessão: a Pilha não tem o que mostrar, e "Nada
// aberto agora" não diz o que fazer. Aqui ela diz, e leva até lá.
//
// ---------- comece sem digitar ----------
// O `OnboardingInicial` da web: as mais populares do próprio Estanty viram
// uma grade de toque, e três toques já dão vida à estante, sem teclado. A
// grade continua aberta depois do primeiro toque — a pessoa ainda está
// escolhendo — até o "Pronto". Sem rede, a grade não vem, e o cartão é o
// de antes: adicionar à mão ou trazer a lista do AniList.
export type PopularDoInicio = {
  chave: string;
  titulo: string;
  capa: string | null;
};

// ---------- os primeiros passos, com o quanto falta ----------
// O checklist do `OnboardingInicial` da web: a obra, a meta e, no Android,
// o Visto Automático. Cada passo se marca sozinho quando acontece, por
// qualquer porta; o que tem atalho (o Visto Automático) é um botão.
export type PassoDoInicio = { rotulo: string; feito: boolean; aoTocar?: () => void };

export function PrimeiroUso({
  aoAdicionar,
  aoImportar,
  populares,
  escolhidas,
  aoEscolher,
  aoConcluir,
  meta,
  passos,
}: {
  aoAdicionar: () => void;
  aoImportar?: () => void;
  populares?: readonly PopularDoInicio[];
  escolhidas?: ReadonlySet<string>;
  aoEscolher?: (chave: string) => void;
  // Só depois de a estante ter alguma obra, por qualquer porta.
  aoConcluir?: () => void;
  meta?: { alvos: readonly number[]; escolhido: number | null; aoEscolher: (n: number) => void };
  passos?: readonly PassoDoInicio[];
}) {
  const { cor } = useTema();
  const grade = populares && populares.length > 0 && aoEscolher ? populares : null;
  const quantas = grade ? grade.filter((p) => escolhidas?.has(p.chave)).length : 0;

  return (
    <Cartao>
      <View style={{ padding: espaco.folgado, gap: espaco.padrao }}>
        <Text
          accessibilityRole="header"
          style={{ fontFamily: familias.display, fontSize: 20, color: cor.ink }}
        >
          {grade ? "Comece sem digitar" : "Sua pilha começa com uma obra"}
        </Text>
        {passos && passos.length > 0 ? <PrimeirosPassos passos={passos} /> : null}
        <Text style={{ fontFamily: familias.corpo, fontSize: 16, lineHeight: 24, color: cor.ink }}>
          {grade
            ? "Toque no que você lê ou quer ler. Entra na Fila da sua estante na hora."
            : "Busque no catálogo ou digite o nome, com o capítulo em que você está."}
        </Text>

        {grade && aoEscolher ? (
          <GradeDePopulares
            itens={grade}
            escolhidas={escolhidas ?? new Set()}
            aoEscolher={aoEscolher}
          />
        ) : null}

        {grade && aoConcluir ? (
          <Pressable
            onPress={aoConcluir}
            accessibilityRole="button"
            accessibilityLabel="Pronto, ir para minha estante"
            style={{
              minHeight: 48,
              justifyContent: "center",
              alignItems: "center",
              borderWidth: borda.padrao,
              borderColor: cor.red,
              borderRadius: raio.medio,
              backgroundColor: cor.red,
            }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.sobreRed }}>
              {quantas === 0
                ? "Pronto, ir para minha estante"
                : `Pronto (${quantas === 1 ? "1 obra" : `${quantas} obras`}) · ir para a estante`}
            </Text>
          </Pressable>
        ) : null}

        {meta ? <EscolhaDaMeta {...meta} /> : null}

        {/* Com a grade, adicionar à mão é o caminho secundário; sem ela,
            é o principal. */}
        <Pressable
          onPress={aoAdicionar}
          accessibilityRole="button"
          accessibilityLabel={grade ? "Adicionar manualmente" : "Adicionar a primeira obra"}
          style={{
            minHeight: 48,
            justifyContent: "center",
            alignItems: "center",
            borderWidth: borda.padrao,
            borderColor: grade ? cor.ink : cor.red,
            borderRadius: raio.medio,
            backgroundColor: grade ? cor.surface : cor.red,
          }}
        >
          <Text
            style={{
              fontFamily: familias.corpoBold,
              fontSize: 15,
              color: grade ? cor.ink : cor.sobreRed,
            }}
          >
            {grade ? "+ Adicionar manualmente" : "+ Adicionar a primeira obra"}
          </Text>
        </Pressable>
        {/* Quem já acompanha em outro site tem a lista pronta lá:
            recadastrar à mão é o motivo mais comum de não voltar (o
            onboarding da web oferece o mesmo). */}
        {aoImportar ? (
          <Pressable
            onPress={aoImportar}
            accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: "center", alignItems: "center" }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
              Trazer minha lista do AniList
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Cartao>
  );
}

function PrimeirosPassos({ passos }: { passos: readonly PassoDoInicio[] }) {
  const { cor } = useTema();
  const feitos = passos.filter((p) => p.feito).length;
  return (
    <View style={{ gap: espaco.respiro }}>
      <Text
        accessibilityLabel={`Primeiros passos: ${feitos} de ${passos.length} feitos`}
        style={{
          fontFamily: familias.corpoBold,
          fontSize: tipografia.meta.tamanho,
          color: cor.muted,
        }}
      >
        Primeiros passos · {feitos} de {passos.length}
      </Text>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          height: 6,
          borderRadius: raio.pequeno,
          backgroundColor: cor.surface2,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            width: `${Math.round((feitos / passos.length) * 100)}%`,
            height: "100%",
            backgroundColor: feitos === passos.length ? cor.green : cor.red,
          }}
        />
      </View>
      {passos.map((passo, i) => {
        const tocavel = !passo.feito && passo.aoTocar;
        const linha = (
          <>
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: borda.padrao,
                borderColor: passo.feito ? cor.green : cor.contorno,
                backgroundColor: passo.feito ? cor.green : "transparent",
                justifyContent: "center",
                alignItems: "center",
              }}
            >
              <Text
                style={{
                  fontFamily: familias.corpoBold,
                  fontSize: 12,
                  color: passo.feito ? cor.paper : cor.muted,
                }}
              >
                {passo.feito ? "✓" : String(i + 1)}
              </Text>
            </View>
            <Text
              style={{
                flex: 1,
                fontFamily: passo.feito ? familias.corpo : familias.corpoSemibold,
                fontSize: 14,
                color: passo.feito ? cor.muted : cor.ink,
                textDecorationLine: passo.feito ? "line-through" : "none",
              }}
            >
              {passo.rotulo}
            </Text>
            {tocavel ? <IconeChevronDir tamanho={16} cor={cor.muted} /> : null}
          </>
        );
        const estilo = {
          flexDirection: "row" as const,
          alignItems: "center" as const,
          gap: espaco.apertado,
          minHeight: tocavel ? 44 : 28,
        };
        const nome = `${passo.feito ? "Feito" : "Falta"}: ${passo.rotulo}`;
        return tocavel ? (
          <Pressable
            key={passo.rotulo}
            onPress={passo.aoTocar}
            accessibilityRole="button"
            accessibilityLabel={nome}
            style={estilo}
          >
            {linha}
          </Pressable>
        ) : (
          <View key={passo.rotulo} accessible accessibilityLabel={nome} style={estilo}>
            {linha}
          </View>
        );
      })}
    </View>
  );
}

const COLUNAS_DA_GRADE = 4;

function GradeDePopulares({
  itens,
  escolhidas,
  aoEscolher,
}: {
  itens: readonly PopularDoInicio[];
  escolhidas: ReadonlySet<string>;
  aoEscolher: (chave: string) => void;
}) {
  const { cor } = useTema();
  // A largura da capa sai da largura do cartão: quatro por linha em
  // qualquer telefone. Antes de medir, um palpite que cabe no menor.
  const [largura, setLargura] = useState(0);
  const lado =
    largura > 0
      ? Math.floor((largura - (COLUNAS_DA_GRADE - 1) * espaco.apertado) / COLUNAS_DA_GRADE)
      : 64;

  return (
    <View
      onLayout={(e) => setLargura(e.nativeEvent.layout.width)}
      style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}
    >
      {itens.map((item) => {
        const ja = escolhidas.has(item.chave);
        return (
          <Pressable
            key={item.chave}
            onPress={() => (ja ? undefined : aoEscolher(item.chave))}
            accessibilityRole="button"
            accessibilityLabel={ja ? `${item.titulo}, já na estante` : `Adicionar ${item.titulo}`}
            accessibilityState={{ selected: ja }}
            style={{ width: lado, gap: espaco.respiro }}
          >
            <View>
              <Capa
                url={item.capa}
                nome={item.titulo}
                largura={lado}
                altura={Math.round(lado * 1.42)}
              />
              {ja ? (
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{
                    position: "absolute",
                    top: 4,
                    right: 4,
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    borderWidth: borda.padrao,
                    borderColor: cor.ink,
                    backgroundColor: cor.green,
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.paper }}>
                    ✓
                  </Text>
                </View>
              ) : null}
            </View>
            <Text
              numberOfLines={2}
              style={{
                fontFamily: familias.corpoSemibold,
                fontSize: 12,
                lineHeight: 15,
                color: ja ? cor.muted : cor.ink,
              }}
            >
              {item.titulo}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------- a meta escolhida, e não herdada ----------
// Os 30 do banco eram a meta de quem nunca foi perguntado. Quatro números
// de um toque, que a barra da semana mostra na hora.
function EscolhaDaMeta({
  alvos,
  escolhido,
  aoEscolher,
}: {
  alvos: readonly number[];
  escolhido: number | null;
  aoEscolher: (n: number) => void;
}) {
  const { cor } = useTema();
  return (
    <View style={{ gap: espaco.apertado }}>
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: tipografia.meta.tamanho,
          color: cor.muted,
        }}
      >
        Quantos capítulos ou episódios por semana?
      </Text>
      <View style={{ flexDirection: "row", gap: espaco.apertado }}>
        {alvos.map((n) => {
          const ligado = escolhido === n;
          return (
            <Pressable
              key={n}
              onPress={() => aoEscolher(n)}
              accessibilityRole="button"
              accessibilityLabel={`Meta de ${n} por semana`}
              accessibilityState={{ selected: ligado }}
              style={{
                flex: 1,
                minHeight: 44,
                justifyContent: "center",
                alignItems: "center",
                borderWidth: borda.padrao,
                borderColor: cor.ink,
                borderRadius: raio.redondo,
                backgroundColor: ligado ? cor.ink : cor.surface,
              }}
            >
              <Text
                style={{
                  fontFamily: familias.corpoBold,
                  fontSize: 15,
                  color: ligado ? cor.paper : cor.ink,
                }}
              >
                {n}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export type ItemDeProgresso = {
  chave: string;
  nome: string;
  quanto: string;
  quando: string;
  aoAbrir: () => void;
};

export function UltimosProgressos({ itens }: { itens: readonly ItemDeProgresso[] }) {
  const { cor } = useTema();
  if (!itens.length) return null;
  return (
    <View style={{ gap: espaco.apertado }}>
      <TituloDeSecao>Últimos progressos</TituloDeSecao>
      {itens.map((item) => (
        <Pressable
          key={item.chave}
          onPress={item.aoAbrir}
          accessibilityRole="button"
          accessibilityLabel={`${item.nome}, ${item.quanto}, ${item.quando}`}
          style={{
            minHeight: 44,
            flexDirection: "row",
            alignItems: "center",
            gap: espaco.padrao,
            borderBottomWidth: 1,
            borderBottomColor: cor.surface2,
          }}
        >
          <Text
            numberOfLines={1}
            style={{ flex: 1, fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}
          >
            {item.nome}
          </Text>
          {/* A data numa coluna de largura fixa: "ontem" e "30/09"
              terminam no mesmo lugar (no primeiro APK, cada linha acabava
              num ponto). */}
          <Text style={{ fontFamily: familias.corpo, fontSize: 14, color: cor.green }}>
            {item.quanto}
          </Text>
          <Text
            numberOfLines={1}
            style={{
              fontFamily: familias.corpo,
              fontSize: tipografia.meta.tamanho,
              color: cor.muted,
              width: 50,
              textAlign: "right",
            }}
          >
            {item.quando}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

// ---------- as lombadas em carrossel ----------
// A estante inteira cabe de lado, na largura do polegar. Cada lombada é um
// botão com nome e status para o leitor de tela, e a rolagem horizontal é
// a do sistema — que o VoiceOver e o TalkBack já sabem atravessar.
const alturaDaLombada = (id: string) =>
  106 + (Array.from(id).reduce((soma, c) => soma + c.charCodeAt(0), 0) % 17);

export function CarrosselDeLombadas({
  obras,
  aoAbrir,
  aoVerTudo,
}: {
  obras: readonly Obra[];
  aoAbrir: (obra: Obra) => void;
  aoVerTudo: () => void;
}) {
  const { cor } = useTema();
  if (!obras.length) return null;
  return (
    <View style={{ gap: espaco.apertado }}>
      <TituloDeSecao
        acao={{ rotulo: "Ver tudo", rotuloAcessivel: "Ver a estante inteira", aoTocar: aoVerTudo }}
      >
        Na estante
      </TituloDeSecao>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel={`Lombadas da estante, ${obras.length} obras`}
          contentContainerStyle={{
            gap: espaco.apertado,
            paddingTop: espaco.respiro,
            alignItems: "flex-end",
          }}
        >
          {obras.map((obra) => (
            <Lombada
              key={obra.id}
              obra={obra}
              altura={alturaDaLombada(obra.id)}
              aoAbrir={() => aoAbrir(obra)}
            />
          ))}
        </ScrollView>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ height: 3, backgroundColor: cor.ink, borderRadius: 2 }}
        />
      </View>
    </View>
  );
}

// ---------- o convite do Visto Automático ----------
// Compacto e dispensável: aparece só para quem tem o que assistir na
// estante e ainda não deu o acesso (ver recursos/assistindo/convite).
export function ConviteDoVistoAutomatico({
  aoConfigurar,
  aoDispensar,
}: {
  aoConfigurar: () => void;
  aoDispensar: () => void;
}) {
  const { cor } = useTema();
  return (
    <Cartao arredondamento={raio.grande}>
      <View style={{ padding: espaco.folgado, gap: espaco.apertado }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.padrao }}>
          <QuadroDeIcone icone={IconeTV} cor={cor.blue} />
          <Text
            accessibilityRole="header"
            style={{ flex: 1, fontFamily: familias.corpoBold, fontSize: 16, color: cor.ink }}
          >
            Marque episódios automaticamente
          </Text>
        </View>
        <Text style={{ fontFamily: familias.corpo, fontSize: 14, lineHeight: 20, color: cor.ink }}>
          Assiste na Netflix, HBO Max, Disney+ ou Crunchyroll? O Estanty pode detectar o que você
          termina e atualizar sua estante.
        </Text>
        <View style={{ flexDirection: "row", gap: espaco.apertado }}>
          <Pressable
            onPress={aoConfigurar}
            accessibilityRole="button"
            accessibilityLabel="Configurar agora"
            style={{
              flex: 1,
              minHeight: 44,
              justifyContent: "center",
              alignItems: "center",
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.medio,
              backgroundColor: cor.ink,
            }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.paper }}>
              Configurar agora
            </Text>
          </Pressable>
          <Pressable
            onPress={aoDispensar}
            accessibilityRole="button"
            accessibilityLabel="Agora não"
            style={{
              flex: 1,
              minHeight: 44,
              justifyContent: "center",
              alignItems: "center",
              borderWidth: borda.padrao,
              borderColor: cor.ink,
              borderRadius: raio.medio,
              backgroundColor: cor.surface,
            }}
          >
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
              Agora não
            </Text>
          </Pressable>
        </View>
      </View>
    </Cartao>
  );
}
