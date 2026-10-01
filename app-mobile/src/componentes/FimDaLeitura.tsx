import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { TituloDeSecao } from "@/componentes/Tela";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { diaLocal } from "@/nucleo/datas";
import { TAG_ARQUIVO, estaArquivada, tagsVisiveis } from "@/nucleo/filtros";
import { lerTags } from "@/nucleo/limites";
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
        borderRadius: raio.pequeno,
        backgroundColor: cor.surface,
      }}
    >
      <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 14, color: cor.ink }}>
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

// ---------- editar nome e tags ----------
// O repositório sempre aceitou os dois (`mudarCampos`), e nenhuma tela
// chamava. As tags são escritas separadas por vírgula, como na web. A tag
// reservada do arquivo não aparece no campo e NÃO se perde ao salvar: quem
// edita as tags de uma obra arquivada não a desarquiva sem querer.
export function tagsParaGravar(obra: Pick<Obra, "tags">, texto: string): string[] {
  const escritas = lerTags(texto).filter((t) => t !== TAG_ARQUIVO);
  return estaArquivada(obra) ? [...escritas, TAG_ARQUIVO] : escritas;
}

export function EditarObra({
  obra,
  aoSalvar,
}: {
  obra: Obra;
  aoSalvar: (campos: { name: string; tags: string[]; serie: string }) => void;
}) {
  const { cor } = useTema();
  const [nome, setNome] = useState(obra.name);
  const [tags, setTags] = useState(tagsVisiveis(obra).join(", "));
  // A pasta (Passo 9d, ADR 0030): duas ou mais obras com o mesmo nome aqui
  // viram uma pilha na Estante. É o único jeito de criar uma pelo app.
  const [pasta, setPasta] = useState(obra.serie ?? "");
  const mudou =
    nome.trim() !== obra.name ||
    tags !== tagsVisiveis(obra).join(", ") ||
    pasta.trim() !== (obra.serie ?? "");

  const campo = {
    borderWidth: borda.padrao,
    borderColor: cor.ink,
    borderRadius: raio.pequeno,
    backgroundColor: cor.surface,
    paddingHorizontal: espaco.padrao,
    paddingVertical: espaco.apertado,
    minHeight: 44,
    fontFamily: familias.corpo,
    fontSize: tipografia.corpo.tamanho,
    color: cor.ink,
  } as const;

  return (
    <View style={{ gap: espaco.apertado }}>
      <TituloDeSecao>Editar</TituloDeSecao>
      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>Nome</Text>
      <TextInput
        value={nome}
        onChangeText={setNome}
        accessibilityLabel="Nome da obra"
        style={campo}
      />
      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
        Tags, separadas por vírgula
      </Text>
      <TextInput
        value={tags}
        onChangeText={setTags}
        accessibilityLabel="Tags, separadas por vírgula"
        autoCapitalize="none"
        placeholder="seinen, favorito do ano"
        placeholderTextColor={cor.muted}
        style={campo}
      />
      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>Pasta / coleção</Text>
      <TextInput
        value={pasta}
        onChangeText={setPasta}
        accessibilityLabel="Pasta ou coleção"
        accessibilityHint="Obras com o mesmo nome de pasta ficam juntas na Estante"
        placeholder="Fate, Universo Marvel…"
        placeholderTextColor={cor.muted}
        style={campo}
      />
      <Pressable
        onPress={() => aoSalvar({ name: nome, tags: tagsParaGravar(obra, tags), serie: pasta })}
        disabled={!mudou}
        accessibilityRole="button"
        accessibilityState={{ disabled: !mudou }}
        accessibilityLabel="Salvar nome, tags e pasta"
        style={{
          minHeight: 44,
          justifyContent: "center",
          alignItems: "center",
          borderWidth: borda.padrao,
          borderColor: mudou ? cor.ink : cor.linha,
          borderRadius: raio.pilula,
          backgroundColor: mudou ? cor.red : cor.disabledBg,
        }}
      >
        <Text
          style={{
            fontFamily: familias.corpoExtrabold,
            fontSize: 14,
            color: mudou ? cor.sobreRed : cor.muted,
          }}
        >
          Salvar
        </Text>
      </Pressable>
    </View>
  );
}
