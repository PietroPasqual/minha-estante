import * as Haptics from "expo-haptics";
import { Stack, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { CaixaDeMarcar } from "@/componentes/CaixaDeMarcar";
import { Chip } from "@/componentes/FiltrosDaEstante";
import { AvisoDoFormulario } from "@/componentes/Formulario";
import { IconeTipo } from "@/componentes/Icones";
import { Cartao } from "@/componentes/Cartao";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { prepararImportacao, resumoDaImportacao, type Previa } from "@/nucleo/importar";
import { fmtChap, rotuloDoStatus, tipoDe } from "@/nucleo/tipos";
import { ambienteDoCatalogo } from "@/recursos/catalogo/contexto";
import { avisarEstante } from "@/recursos/estante/avisos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import { jaDesceu } from "@/recursos/estante/descer";
import type { Obra } from "@/recursos/estante/repositorio";
import { lerListaDoAniList } from "@/recursos/importar/anilist";
import { registrar } from "@/seguranca/logger";
import { useSincronizacao } from "@/sync/useSincronizacao";

// ---------- importar uma lista de fora (Passo 9i, ADR 0035) ----------
// O `ImportarModal` da web, como tela: a fonte, a PRÉVIA (nada é gravado
// antes de a pessoa ver o que vai entrar e o que já está na estante), a
// gravação com andamento e o resumo.
//
// Só o AniList, que se lê pelo @. O MyAnimeList é por arquivo (.xml.gz) e
// pediria duas dependências novas para escolher e descompactar o arquivo;
// o Trakt nem a web oferece (falta a chave). Ver o ADR.
type Fase = "fonte" | "previa" | "gravando" | "fim";

const PASSOS = ["1. Usuário", "2. Prévia", "3. Pronto"] as const;

function PassosDaImportacao({ fase }: { fase: Fase }) {
  const { cor } = useTema();
  const atual = fase === "fonte" ? 0 : fase === "fim" ? 2 : 1;
  return (
    <View
      testID="passos-da-importacao"
      accessible
      accessibilityLabel={`Etapa ${atual + 1} de ${PASSOS.length}: ${PASSOS[atual]?.slice(3)}`}
      style={{ flexDirection: "row", gap: espaco.apertado }}
    >
      {PASSOS.map((rotulo, i) => {
        const ativo = i === atual;
        return (
          <View key={rotulo} style={{ flex: 1, gap: espaco.respiro }}>
            <View
              testID={`barra-do-passo-${i}`}
              style={{
                height: 4,
                borderRadius: raio.pequeno,
                backgroundColor: ativo ? cor.red : i < atual ? cor.ink : cor.contorno,
              }}
            />
            <Text
              numberOfLines={1}
              style={{
                fontFamily: ativo ? familias.corpoBold : familias.corpo,
                fontSize: tipografia.meta.tamanho,
                color: ativo ? cor.ink : cor.muted,
              }}
            >
              {rotulo}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

export default function Importar() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();
  const { disparar } = useSincronizacao();
  const [fase, setFase] = useState<Fase>("fonte");
  const [nick, setNick] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [lendo, setLendo] = useState(false);
  const [focado, setFocado] = useState(false);
  const [previa, setPrevia] = useState<Previa<Obra> | null>(null);
  const [marcadas, setMarcadas] = useState<Set<number>>(() => new Set());
  const [andamento, setAndamento] = useState({ feitas: 0, total: 0 });
  const [fim, setFim] = useState<{ criadas: number; falhas: number; duplicadas: number } | null>(
    null
  );
  const textoMenor = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };

  // ---------- a prévia só vale contra a estante que JÁ desceu ----------
  // Antes da primeira descida, o que a pessoa tem na web ainda não está no
  // aparelho, e tudo apareceria como novo. A tela pede a sincronização e
  // diz por que esperar.
  const verPrevia = async () => {
    if (!userId || lendo) return;
    setErro(null);
    if (!jaDesceu(userId)) {
      disparar("manual");
      setErro(
        "Sua estante ainda está chegando do servidor. Espere um instante e tente de novo — sem isso, o que você já tem apareceria como novo."
      );
      return;
    }
    setLendo(true);
    try {
      const entradas = await lerListaDoAniList(nick, await ambienteDoCatalogo());
      const obras = await (await obterRepositorio()).todas(userId);
      const r = prepararImportacao(entradas, obras);
      if (!r.novas.length && !r.duplicadas.length) {
        setErro("Não achei obras nessa lista.");
        return;
      }
      setPrevia(r);
      setMarcadas(new Set(r.novas.map((_, i) => i)));
      setFase("previa");
    } catch (e) {
      // As frases do leitor já são para a pessoa; o resto vira uma geral.
      const frase = e instanceof Error && e.message ? e.message : null;
      if (!frase) registrar.erro("a importação não conseguiu ler a lista", e);
      setErro(frase ?? "Não consegui ler essa lista.");
    } finally {
      setLendo(false);
    }
  };

  const gravar = async () => {
    if (!userId || !previa) return;
    const itens = previa.novas.filter((_, i) => marcadas.has(i)).map((n) => n.obra);
    if (!itens.length) return;
    setFase("gravando");
    setAndamento({ feitas: 0, total: itens.length });
    try {
      const repo = await obterRepositorio();
      const { criadas, falhas } = await repo.importar(userId, itens, (feitas, total) =>
        setAndamento({ feitas, total })
      );
      setFim({ criadas, falhas, duplicadas: previa.duplicadas.length });
      if (criadas) {
        avisarEstante(userId);
        // as obras sobem agora, e não na próxima vez que o app voltar
        disparar("manual");
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    } catch (e) {
      registrar.erro("a importação falhou ao gravar", e);
      setFim({ criadas: 0, falhas: itens.length, duplicadas: previa.duplicadas.length });
    }
    setFase("fim");
  };

  const alternar = (i: number) =>
    setMarcadas((antes) => {
      const novo = new Set(antes);
      if (novo.has(i)) novo.delete(i);
      else novo.add(i);
      return novo;
    });

  const botao = (rotulo: string, aoTocar: () => void, principal = false, desligado = false) => (
    <Pressable
      onPress={aoTocar}
      disabled={desligado}
      accessibilityRole="button"
      accessibilityState={{ disabled: desligado }}
      style={{
        minHeight: 48,
        borderWidth: principal ? borda.padrao : 0,
        borderColor: cor.ink,
        borderRadius: raio.pequeno,
        overflow: "hidden",
      }}
    >
      {({ pressed }) => (
        <View
          testID={`fundo-de-${rotulo}`}
          style={{
            flex: 1,
            minHeight: principal ? 48 - 2 * borda.padrao : 48,
            justifyContent: "center",
            paddingHorizontal: espaco.folgado,
            backgroundColor: principal
              ? desligado
                ? cor.disabledBg
                : cor.red
              : pressed
                ? cor.surface2
                : "transparent",
            opacity: principal && !desligado && pressed ? 0.85 : 1,
          }}
        >
          <Text
            style={{
              fontFamily: familias.corpoBold,
              fontSize: 15,
              color: principal ? (desligado ? cor.muted : cor.sobreRed) : cor.ink,
            }}
          >
            {rotulo}
          </Text>
        </View>
      )}
    </Pressable>
  );

  return (
    <>
      <Stack.Screen options={{ title: "Importar lista" }} />
      <Tela titulo="Importar lista" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
        <PassosDaImportacao fase={fase} />
        {fase === "fonte" ? (
          <>
            <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 }}>
              Traga sua lista do AniList. Você vê tudo o que vai entrar antes de qualquer coisa ser
              salva.
            </Text>
            <TituloDeSecao>Seu usuário no AniList</TituloDeSecao>
            <TextInput
              value={nick}
              onChangeText={(t) => {
                setNick(t);
                setErro(null);
              }}
              placeholder="fulano"
              placeholderTextColor={cor.muted}
              accessibilityLabel="Seu usuário no AniList"
              autoCapitalize="none"
              autoCorrect={false}
              onFocus={() => setFocado(true)}
              onBlur={() => setFocado(false)}
              style={{
                minHeight: 48,
                borderWidth: borda.padrao,
                borderColor: erro || focado ? cor.red : cor.ink,
                borderRadius: raio.pequeno,
                backgroundColor: cor.surface,
                paddingHorizontal: espaco.padrao,
                fontFamily: familias.corpo,
                fontSize: tipografia.corpo.tamanho,
                color: cor.ink,
              }}
            />
            {/* A anotação de cada entrada é privada no AniList, e esta
                leitura é a pública: dizer antes evita procurar depois. */}
            <Text style={textoMenor}>
              A lista precisa estar pública no AniList (Settings → Lists). Mangá e anime vêm juntos.
              Progresso, nota, situação e gêneros vêm; a sua anotação pessoal de cada obra não — ela
              é privada no AniList, e esta leitura é a pública.
            </Text>
            <Text style={textoMenor}>
              O MyAnimeList ainda não: ele exporta um arquivo, e abrir arquivo no app está para
              depois.
            </Text>
            <AvisoDoFormulario texto={erro} erro />
            <View
              style={{ flexDirection: "row", justifyContent: "flex-end", gap: espaco.apertado }}
            >
              {botao("Cancelar", () => router.back())}
              {botao(
                lendo ? "Lendo…" : "Ver prévia",
                () => void verPrevia(),
                true,
                lendo || !nick.trim()
              )}
            </View>
          </>
        ) : null}

        {fase === "previa" && previa ? (
          <>
            <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 }}>
              <Text style={{ fontFamily: familias.corpoBold }}>{previa.novas.length}</Text>{" "}
              {previa.novas.length === 1 ? "obra" : "obras"} para importar
              {previa.duplicadas.length > 0
                ? ` · ${previa.duplicadas.length} ${previa.duplicadas.length === 1 ? "já está" : "já estão"} na estante`
                : ""}
            </Text>
            {previa.novas.length > 0 ? (
              <View style={{ flexDirection: "row" }}>
                <Chip
                  rotulo={
                    marcadas.size === previa.novas.length ? "Desmarcar todas" : "Marcar todas"
                  }
                  ativo={false}
                  aoTocar={() =>
                    setMarcadas(
                      marcadas.size === previa.novas.length
                        ? new Set()
                        : new Set(previa.novas.map((_, i) => i))
                    )
                  }
                />
              </View>
            ) : (
              <Text style={textoMenor}>
                Tudo dessa lista já está na sua estante. Nada a importar.
              </Text>
            )}
            {previa.novas.length > 0 ? (
              <Cartao discreto>
                {previa.novas.map((item, i) => {
                  const t = tipoDe(item.obra);
                  const progresso = item.obra.lastChapter
                    ? `${fmtChap(item.obra.chapter)}/${fmtChap(item.obra.lastChapter)} ${t.unidade}`
                    : `${fmtChap(item.obra.chapter)} ${t.unidade}`;
                  const marcada = marcadas.has(i);
                  return (
                    <Pressable
                      key={`${item.obra.tipo}-${item.obra.name}-${i}`}
                      onPress={() => alternar(i)}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: marcada }}
                      accessibilityLabel={`${item.obra.name}, ${rotuloDoStatus(item.obra)}, ${progresso}`}
                      style={{
                        minHeight: 52,
                        borderTopWidth: i > 0 ? borda.fina : 0,
                        borderTopColor: cor.linha,
                      }}
                    >
                      {({ pressed }) => (
                        <View
                          testID={`linha-da-previa-${i}`}
                          style={{
                            flex: 1,
                            minHeight: 52,
                            flexDirection: "row",
                            alignItems: "center",
                            gap: espaco.padrao,
                            paddingHorizontal: espaco.padrao,
                            paddingVertical: espaco.apertado,
                            backgroundColor: pressed ? cor.surface2 : "transparent",
                          }}
                        >
                          <CaixaDeMarcar marcada={marcada} />
                          <View style={{ flex: 1 }}>
                            <Text
                              numberOfLines={2}
                              style={{
                                fontFamily: familias.corpoBold,
                                fontSize: 15,
                                color: cor.ink,
                              }}
                            >
                              {item.obra.name}
                            </Text>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                              <IconeTipo tipo={item.obra.tipo} tamanho={14} cor={cor.muted} />
                              <Text style={[textoMenor, { flexShrink: 1 }]}>
                                {rotuloDoStatus(item.obra)} · {progresso}
                              </Text>
                            </View>
                          </View>
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </Cartao>
            ) : null}
            {/* As repetidas ficam embaixo e recolhidas: respondem "cadê as
                outras?" sem empurrar as novas para fora da tela. */}
            {previa.duplicadas.length > 0 ? (
              <Cartao>
                <View style={{ padding: espaco.padrao, gap: espaco.respiro }}>
                  <Text style={{ fontFamily: familias.corpoBold, fontSize: 14, color: cor.ink }}>
                    {previa.duplicadas.length === 1
                      ? "1 já está na estante (não será importada)"
                      : `${previa.duplicadas.length} já estão na estante (não serão importadas)`}
                  </Text>
                  <Text style={textoMenor}>
                    {previa.duplicadas.map((d) => d.obra.name).join(" · ")}
                  </Text>
                </View>
              </Cartao>
            ) : null}
            <View
              style={{ flexDirection: "row", justifyContent: "flex-end", gap: espaco.apertado }}
            >
              {botao("Voltar", () => setFase("fonte"))}
              {botao(
                `Importar${marcadas.size > 0 ? ` ${marcadas.size}` : ""}`,
                () => void gravar(),
                true,
                marcadas.size === 0
              )}
            </View>
          </>
        ) : null}

        {fase === "gravando" ? (
          <Cartao>
            <View style={{ padding: espaco.folgado, gap: espaco.padrao }}>
              <Text
                style={{
                  fontFamily: familias.corpoBold,
                  fontSize: tipografia.corpo.tamanho,
                  color: cor.ink,
                }}
              >
                Importando… não feche esta tela.
              </Text>
              <View
                testID="barra-da-importacao"
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel="Progresso da importação"
                accessibilityValue={{
                  min: 0,
                  max: Math.max(1, andamento.total),
                  now: andamento.feitas,
                }}
                style={{
                  height: 10,
                  borderRadius: raio.pequeno,
                  borderWidth: borda.fina,
                  borderColor: cor.contorno,
                  backgroundColor: cor.surface2,
                  overflow: "hidden",
                }}
              >
                <View
                  testID="preenchimento-da-importacao"
                  style={{
                    width: `${Math.round((andamento.feitas / Math.max(1, andamento.total)) * 100)}%`,
                    height: "100%",
                    backgroundColor: cor.red,
                  }}
                />
              </View>
              <Text
                accessibilityLiveRegion="polite"
                style={{ fontFamily: familias.contador, fontSize: 22, color: cor.ink }}
              >
                {andamento.feitas} de {andamento.total}
              </Text>
            </View>
          </Cartao>
        ) : null}

        {fase === "fim" && fim ? (
          <>
            <Cartao>
              <View style={{ flexDirection: "row" }}>
                <View
                  testID="faixa-do-resumo"
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{
                    width: 4,
                    backgroundColor:
                      fim.criadas === 0 ? cor.red : fim.falhas > 0 ? cor.gold : cor.green,
                  }}
                />
                <View style={{ flex: 1, padding: espaco.folgado, gap: espaco.apertado }}>
                  <Text
                    accessibilityRole="header"
                    style={{ fontFamily: familias.corpoBold, fontSize: 18, color: cor.ink }}
                  >
                    {resumoDaImportacao(fim)}
                  </Text>
                  {fim.criadas > 0 ? (
                    <Text style={textoMenor}>
                      Já estão no aparelho, e sobem para a sua conta assim que houver rede.
                    </Text>
                  ) : null}
                  {fim.falhas > 0 ? (
                    <Text style={textoMenor}>
                      As que falharam não entraram e podem ser adicionadas à mão — o resto está na
                      estante.
                    </Text>
                  ) : null}
                </View>
              </View>
            </Cartao>
            <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
              {botao("Fechar", () => router.back(), true)}
            </View>
          </>
        ) : null}
      </Tela>
    </>
  );
}
