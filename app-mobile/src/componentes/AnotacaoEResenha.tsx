import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { TituloDeSecao } from "@/componentes/Tela";
import { ESCALA_MAXIMA_DO_SIMBOLO } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { LIMITE_RESENHA, resenhaValida } from "@/nucleo/resenha";
import type { Obra } from "@/recursos/estante/repositorio";

// ---------- anotação e resenha no detalhe (Passo 9c, ADR 0029) ----------
// As duas são texto livre da pessoa sobre a obra, e diferem em quem lê: a
// anotação é privada (só ela vê, a não ser que marque para o perfil); a
// resenha é a opinião que a web publica no feed. Quem guarda as regras é o
// repositório; aqui só o que a tela mostra e oferece.

function useEstilos() {
  const { cor } = useTema();
  return {
    cor,
    campo: {
      borderWidth: borda.padrao,
      borderColor: cor.contorno,
      borderRadius: raio.medio,
      backgroundColor: cor.surface,
      paddingHorizontal: espaco.folgado,
      paddingVertical: espaco.apertado,
      minHeight: 88,
      textAlignVertical: "top" as const,
      fontFamily: familias.corpo,
      fontSize: tipografia.corpo.tamanho,
      color: cor.ink,
    },
  };
}

// A caixa de marcar do React Native não existe; esta é um botão com o
// papel de `checkbox` e o estado em `checked`, que o leitor de tela anuncia.
function Marca({
  rotulo,
  dica,
  marcada,
  aoAlternar,
}: {
  rotulo: string;
  dica?: string;
  marcada: boolean;
  aoAlternar: () => void;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoAlternar}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: marcada }}
      accessibilityLabel={rotulo}
      accessibilityHint={dica}
      style={{ flexDirection: "row", gap: espaco.apertado, minHeight: 44, alignItems: "center" }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderWidth: borda.padrao,
          borderColor: marcada ? cor.red : cor.contorno,
          borderRadius: 6,
          backgroundColor: marcada ? cor.red : cor.surface,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {marcada ? (
          <Text
            maxFontSizeMultiplier={ESCALA_MAXIMA_DO_SIMBOLO}
            style={{ color: cor.sobreRed, fontSize: 14 }}
          >
            ✓
          </Text>
        ) : null}
      </View>
      <Text style={{ flex: 1, fontSize: 14, color: cor.ink, lineHeight: 20 }}>
        {rotulo}
        {dica ? <Text style={{ color: cor.muted }}>{` — ${dica}`}</Text> : null}
      </Text>
    </Pressable>
  );
}

function BotaoSalvar({
  rotulo,
  ligado,
  aoTocar,
}: {
  rotulo: string;
  ligado: boolean;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      disabled={!ligado}
      accessibilityRole="button"
      accessibilityState={{ disabled: !ligado }}
      accessibilityLabel={rotulo}
      style={{
        minHeight: 44,
        justifyContent: "center",
        alignItems: "center",
        borderWidth: borda.padrao,
        borderColor: ligado ? cor.red : cor.linha,
        borderRadius: raio.medio,
        backgroundColor: ligado ? cor.red : cor.disabledBg,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoBold,
          fontSize: 14,
          color: ligado ? cor.sobreRed : cor.muted,
        }}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}

// ---------- a anotação ----------
// A marca de publicar fica colada no texto, e some quando não há texto —
// marcar "mostrar no perfil" num campo vazio seria uma permissão esquecida
// esperando o dia em que alguém escrevesse ali (o argumento da web, no
// ObraForm). Nasce desmarcada; o padrão é privado.
export function EditarAnotacao({
  obra,
  aoSalvar,
}: {
  obra: Obra;
  aoSalvar: (texto: string, publica: boolean) => void;
}) {
  const { cor, campo } = useEstilos();
  const [texto, setTexto] = useState(obra.nota ?? "");
  const [publica, setPublica] = useState(obra.notaPublica);
  const temTexto = texto.trim() !== "";
  const mudou = texto.trim() !== (obra.nota ?? "") || (temTexto && publica !== obra.notaPublica);

  return (
    <View style={{ gap: espaco.apertado }}>
      <TituloDeSecao>Anotações</TituloDeSecao>
      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted }}>
        Só você vê, a não ser que marque para o perfil.
      </Text>
      <TextInput
        value={texto}
        onChangeText={setTexto}
        multiline
        accessibilityLabel="Anotações sobre a obra"
        style={campo}
      />
      {temTexto ? (
        <Marca
          rotulo="Mostrar esta anotação no meu perfil"
          dica="quem abre seu perfil no app passa a ler este texto. Sem isto, só você vê."
          marcada={publica}
          aoAlternar={() => setPublica(!publica)}
        />
      ) : null}
      <BotaoSalvar
        rotulo={temTexto || !obra.nota ? "Salvar anotação" : "Apagar anotação"}
        ligado={mudou}
        aoTocar={() => aoSalvar(texto, temTexto && publica)}
      />
    </View>
  );
}

// ---------- a resenha ----------
// Até 2.000 caracteres (a constraint do banco), com contador. "Contém
// spoiler" é a marca que a web usa no feed. Vazia não se salva — a web
// também não oferece apagar uma resenha.
export function EditarResenha({
  obra,
  aoSalvar,
}: {
  obra: Obra;
  aoSalvar: (texto: string, spoiler: boolean) => void;
}) {
  const { cor, campo } = useEstilos();
  const [texto, setTexto] = useState(obra.resenha ?? "");
  const [spoiler, setSpoiler] = useState(obra.resenhaSpoiler);
  const tamanho = texto.trim().length;
  const mudou = texto.trim() !== (obra.resenha ?? "") || spoiler !== obra.resenhaSpoiler;
  const passou = tamanho > LIMITE_RESENHA;

  return (
    <View style={{ gap: espaco.apertado }}>
      <TituloDeSecao>Sua resenha</TituloDeSecao>
      <TextInput
        value={texto}
        onChangeText={setTexto}
        multiline
        accessibilityLabel="Sua resenha"
        style={campo}
      />
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
        <View style={{ flex: 1 }}>
          <Marca
            rotulo="Contém spoiler"
            marcada={spoiler}
            aoAlternar={() => setSpoiler(!spoiler)}
          />
        </View>
        <Text
          accessibilityLabel={`${tamanho} de ${LIMITE_RESENHA} caracteres`}
          style={{
            fontFamily: familias.corpo,
            fontSize: tipografia.meta.tamanho,
            color: passou ? cor.red : cor.muted,
          }}
        >
          {tamanho}/{LIMITE_RESENHA}
        </Text>
      </View>
      <BotaoSalvar
        rotulo="Salvar resenha"
        ligado={mudou && resenhaValida(texto)}
        aoTocar={() => aoSalvar(texto, spoiler)}
      />
    </View>
  );
}
