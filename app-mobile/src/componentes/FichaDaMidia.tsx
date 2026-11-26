import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BotaoQueroComecar } from "@/componentes/BotaoQueroComecar";
import { Capa } from "@/componentes/Capa";
import { entradaDaFolha, useMovimentoReduzido } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { limpar, resumo } from "@/nucleo/catalogo/sinopse";
import { seloDaComunidade, type NotaDaComunidade } from "@/nucleo/comunidade";
import { emPortugues } from "@/nucleo/generos";
import { PUB } from "@/nucleo/publicacao";
import { fmtChap, tipoDe } from "@/nucleo/tipos";
import type { FichaDaMidia as Ficha } from "@/recursos/descobrir/servico";

// ---------- a ficha de uma mídia (Passo 9e, ADR 0031) ----------
// A `FichaMidia` da web: responde "o que é isso?" sem tirar a pessoa da
// lista. É de MÍDIA (a linha do catálogo), e não de obra — fala de coisas
// que podem não estar na sua estante. Abrir é CONSULTA: nada aqui escreve
// no catálogo.
//
// Ela abre CHEIA: o item da lista já traz título, capa e tipo, e a ficha
// desenha isso no primeiro quadro. A consulta completa o resto e pode
// demorar, falhar ou não achar nada — e em nenhum caso a ficha fica
// inútil: o botão de adicionar continua lá.
const NA_PREVIA = 320;

export type EstadoDaFicha =
  { tipo: "carregando" } | { tipo: "falhou" } | { tipo: "pronta"; ficha: Ficha | null };

// O mínimo para o primeiro quadro: o item de uma lista do banco OU uma
// sugestão do catálogo (o "Para você", Passo 9g), que chega com a ficha
// pronta e sem linha em `midias`.
export type ItemDaFicha = { titulo: string; capa_url: string | null; tipo: string };

// A nota de FORA (só o AniList a devolve), com a fonte escrita ao lado:
// uma estrela órfã não diria de quem é.
export type NotaExterna = { valor: number; fonte: string };

export function FichaDaMidia({
  item,
  estado,
  nota,
  notaExterna = null,
  minhaNota,
  naEstante,
  aoTentar,
  aoAdicionar,
  aoAbrirNaEstante,
  aoFechar,
}: {
  item: ItemDaFicha | null;
  estado: EstadoDaFicha;
  nota: NotaDaComunidade | null;
  notaExterna?: NotaExterna | null;
  minhaNota: number | null;
  naEstante: boolean;
  aoTentar: () => void;
  aoAdicionar: () => Promise<void>;
  aoAbrirNaEstante: () => void;
  aoFechar: () => void;
}) {
  const { cor } = useTema();
  const movimentoReduzido = useMovimentoReduzido();
  const insercoes = useSafeAreaInsets();
  const [inteira, setInteira] = useState(false);

  if (!item) return null;

  const d = estado.tipo === "pronta" ? estado.ficha : null;
  const titulo = item.titulo || d?.titulo || "";
  const tipo = tipoDe({ tipo: item.tipo || d?.tipo });
  // Conteúdo adulto: a descoberta não o descreve (nem sinopse, nem gênero).
  const adulto = Boolean(d?.adulto);
  const sinopse = adulto ? "" : limpar(d?.sinopse);
  const previa = resumo(sinopse, NA_PREVIA);
  const temMais = sinopse.length > previa.length;
  const generos = adulto || !d ? [] : d.generos.map(emPortugues).filter(Boolean).slice(0, 6);
  const meta = [
    tipo.label,
    d?.ano ? String(d.ano) : null,
    d?.pub ? PUB[d.pub].label : null,
    d && d.total && d.total > 0 ? `${fmtChap(d.total)} ${tipo.unidade}` : null,
  ].filter(Boolean);
  const alternativos = (d?.titulo_alt ?? [])
    .filter((t) => t.trim().toLowerCase() !== titulo.trim().toLowerCase())
    .slice(0, 2);
  const daComunidade = seloDaComunidade(nota);
  const textoMenor = { fontSize: tipografia.meta.tamanho, color: cor.muted } as const;

  return (
    <Modal
      visible
      transparent
      animationType={entradaDaFolha(movimentoReduzido)}
      onRequestClose={aoFechar}
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        {/* O véu fica fora do leitor de tela: a folha é modal, e fecha pelo
            "Fechar" ou pelo voltar. Para o dedo, tocar fora fecha. */}
        <Pressable
          onPress={aoFechar}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          accessibilityLabel="Fechar a ficha"
          style={StyleSheet.absoluteFill}
        >
          <View style={[StyleSheet.absoluteFill, { backgroundColor: cor.ink, opacity: 0.4 }]} />
        </Pressable>
        <View
          accessibilityViewIsModal
          accessibilityLabel={`Ficha de ${titulo}`}
          style={{
            maxHeight: "85%",
            backgroundColor: cor.paper,
            borderTopLeftRadius: raio.medio,
            borderTopRightRadius: raio.medio,
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            paddingBottom: insercoes.bottom + espaco.padrao,
          }}
        >
          <ScrollView contentContainerStyle={{ padding: espaco.folgado, gap: espaco.padrao }}>
            <View style={{ flexDirection: "row", gap: espaco.padrao }}>
              <Capa
                url={item.capa_url ?? d?.capa_url ?? null}
                nome={titulo}
                largura={84}
                altura={120}
              />
              <View style={{ flex: 1, gap: espaco.respiro }}>
                {/* Sem caixa-alta: é o NOME de uma obra. */}
                <Text
                  accessibilityRole="header"
                  style={{ fontFamily: familias.corpoBold, fontSize: 18, color: cor.ink }}
                >
                  {titulo}
                </Text>
                {alternativos.length > 0 ? (
                  <Text style={textoMenor}>{alternativos.join(" · ")}</Text>
                ) : null}
                <Text style={{ ...textoMenor, fontFamily: familias.contador }}>
                  {meta.join(" · ")}
                </Text>
                {/* Toda nota diz de onde veio: a dos outros e a sua não se
                    substituem, e um "★ 8" solto não diria qual é qual. */}
                {daComunidade ? <Text style={textoMenor}>{daComunidade.descricao}</Text> : null}
                {notaExterna && notaExterna.valor > 0 ? (
                  <Text style={textoMenor}>
                    Nota {fmtChap(Number(notaExterna.valor.toFixed(1)))} de 10 no{" "}
                    {notaExterna.fonte}
                  </Text>
                ) : null}
                {minhaNota !== null && minhaNota > 0 ? (
                  <Text style={textoMenor}>Sua nota: ★ {fmtChap(minhaNota)} de 10</Text>
                ) : null}
              </View>
            </View>

            {generos.length > 0 ? (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.respiro }}>
                {generos.map((g) => (
                  <Text
                    key={String(g)}
                    style={{
                      fontFamily: familias.corpoBold,
                      fontSize: 12,
                      color: cor.ink,
                      backgroundColor: cor.surface2,
                      borderRadius: raio.pilula,
                      paddingHorizontal: espaco.apertado,
                      paddingVertical: 2,
                    }}
                  >
                    {g}
                  </Text>
                ))}
              </View>
            ) : null}

            {adulto ? (
              <Text style={textoMenor}>
                Esta obra é marcada como adulta no catálogo, e o Estanty não descreve esse conteúdo
                na descoberta.
              </Text>
            ) : sinopse ? (
              <View style={{ gap: espaco.respiro }}>
                <Text
                  style={{ fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 }}
                >
                  {inteira ? sinopse : previa}
                </Text>
                {temMais ? (
                  <Pressable
                    onPress={() => setInteira((v) => !v)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: inteira }}
                    style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
                  >
                    <Text style={{ fontFamily: familias.corpoExtrabold, color: cor.ink }}>
                      {inteira ? "Ler menos" : "Ler mais"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {/* "Ainda sem descrição" NÃO é "não deu para buscar": o primeiro
                é o catálogo incompleto, e não há o que tentar de novo. */}
            {estado.tipo === "carregando" ? (
              <Text accessibilityRole="text" style={textoMenor}>
                carregando detalhes…
              </Text>
            ) : null}
            {estado.tipo === "falhou" ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
                <Text style={[textoMenor, { flex: 1 }]}>
                  Não foi possível carregar os detalhes.
                </Text>
                <Pressable
                  onPress={aoTentar}
                  accessibilityRole="button"
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <Text style={{ fontFamily: familias.corpoExtrabold, color: cor.ink }}>
                    Tentar novamente
                  </Text>
                </Pressable>
              </View>
            ) : null}
            {estado.tipo === "pronta" && !adulto && !sinopse ? (
              <Text style={textoMenor}>Esta obra ainda não tem descrição no catálogo.</Text>
            ) : null}

            <View
              style={{ flexDirection: "row", gap: espaco.apertado, justifyContent: "flex-end" }}
            >
              <Pressable
                onPress={aoFechar}
                accessibilityRole="button"
                style={{
                  minHeight: 44,
                  justifyContent: "center",
                  paddingHorizontal: espaco.padrao,
                }}
              >
                <Text style={{ fontFamily: familias.corpoExtrabold, color: cor.ink }}>Fechar</Text>
              </Pressable>
              <BotaoQueroComecar
                titulo={titulo}
                naEstante={naEstante}
                aoAdicionar={aoAdicionar}
                aoAbrir={aoAbrirNaEstante}
              />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
