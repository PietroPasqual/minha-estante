import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

import { Sombra } from "@/componentes/Sombra";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import {
  borda,
  espaco,
  familias,
  raio,
  status as tokensDeStatus,
  tipografia,
} from "@/design/tokens";
import { interpretarTotal } from "@/nucleo/historico";
import { lerTags, type Recusa } from "@/nucleo/limites";
import {
  NOMES_DE_TIPO,
  ORDEM_DOS_STATUS,
  STATUS,
  TIPOS,
  TIPO_PADRAO,
  type NomeDeStatus,
  type NomeDeTipo,
} from "@/nucleo/tipos";
import { obterRepositorio } from "@/recursos/estante/contexto";
import { registrar } from "@/seguranca/logger";

// A web abre o formulário com o capítulo em 1, e não em 0: quem está
// cadastrando uma obra quase sempre já leu o primeiro. O porte não inventa
// uma escolha diferente.
const CAPITULO_INICIAL = "1";

export default function NovaObra() {
  const { cor } = useTema();
  const router = useRouter();
  const userId = useUserId();

  const [tipo, setTipo] = useState<NomeDeTipo>(TIPO_PADRAO);
  const [nome, setNome] = useState("");
  const [capitulo, setCapitulo] = useState(CAPITULO_INICIAL);
  const [total, setTotal] = useState("");
  const [status, setStatus] = useState<NomeDeStatus>("lendo");
  const [tags, setTags] = useState("");
  const [recusa, setRecusa] = useState<Recusa | null>(null);
  const [salvando, setSalvando] = useState(false);

  const unidade = TIPOS[tipo];

  // ---------- salvar não espera a rede ----------
  // A gravação é local e entra na fila; a tela fecha assim que o aparelho
  // confirmou. Um "salvando…" que dependesse do servidor faria a pessoa
  // esperar por algo que já aconteceu — e travaria sem rede, que é
  // justamente quando ela mais precisa anotar o capítulo.
  const salvar = async () => {
    if (!userId || salvando) return;
    setSalvando(true);
    setRecusa(null);
    try {
      const repo = await obterRepositorio();
      await repo.adicionar(userId, {
        name: nome,
        tipo,
        status,
        chapter: Number(capitulo.trim().replace(",", ".")) || 0,
        lastChapter: interpretarTotal(total),
        tags: lerTags(tags),
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } catch (erro) {
      const dele = erro as { campo?: Recusa["campo"]; message?: string };
      if (dele.campo) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setRecusa({ campo: dele.campo, motivo: dele.message ?? "Não deu para salvar." });
      } else {
        registrar.erro("não foi possível adicionar a obra", erro);
        setRecusa({ campo: "nome", motivo: "Não deu para salvar. Tente de novo." });
      }
      setSalvando(false);
    }
  };

  return (
    <Tela titulo="Nova obra" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
      <TituloDeSecao>O que é</TituloDeSecao>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
        {NOMES_DE_TIPO.map((nomeDoTipo) => (
          <Chip
            key={nomeDoTipo}
            rotulo={`${TIPOS[nomeDoTipo].emoji} ${TIPOS[nomeDoTipo].label}`}
            ativo={tipo === nomeDoTipo}
            aoTocar={() => {
              void Haptics.selectionAsync();
              setTipo(nomeDoTipo);
            }}
          />
        ))}
      </View>

      <TituloDeSecao>Nome</TituloDeSecao>
      <Campo
        valor={nome}
        aoMudar={(t) => {
          setNome(t);
          if (recusa?.campo === "nome") setRecusa(null);
        }}
        rotulo="Nome da obra"
        dica="Ex.: Solo Leveling"
        erro={recusa?.campo === "nome" ? recusa.motivo : null}
        autoFocus
      />

      <Sombra>
        <View style={{ padding: espaco.padrao, gap: espaco.padrao }}>
          <Linha
            rotulo={`${unidade.unidadeLonga} atual`}
            valor={capitulo}
            aoMudar={(t) => {
              setCapitulo(t);
              if (recusa?.campo === "capitulo") setRecusa(null);
            }}
            erro={recusa?.campo === "capitulo" ? recusa.motivo : null}
          />
          <Linha
            rotulo={unidade.rotuloTotal}
            valor={total}
            aoMudar={(t) => {
              setTotal(t);
              if (recusa?.campo === "capituloFinal") setRecusa(null);
            }}
            dica="—"
            erro={recusa?.campo === "capituloFinal" ? recusa.motivo : null}
          />
        </View>
      </Sombra>

      <TituloDeSecao>Status</TituloDeSecao>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
        {ORDEM_DOS_STATUS.map((nomeDoStatus) => (
          <Chip
            key={nomeDoStatus}
            rotulo={STATUS[nomeDoStatus].label}
            ativo={status === nomeDoStatus}
            corAtiva={cor[tokensDeStatus[nomeDoStatus].cor]}
            aoTocar={() => {
              void Haptics.selectionAsync();
              setStatus(nomeDoStatus);
            }}
          />
        ))}
      </View>

      <TituloDeSecao>Tags</TituloDeSecao>
      <Campo
        valor={tags}
        aoMudar={(t) => {
          setTags(t);
          if (recusa?.campo === "tags") setRecusa(null);
        }}
        rotulo="Tags, separadas por vírgula"
        dica="ação, fantasia"
        erro={recusa?.campo === "tags" ? recusa.motivo : null}
      />

      <Pressable
        onPress={() => void salvar()}
        disabled={salvando}
        accessibilityRole="button"
        accessibilityState={{ disabled: salvando }}
        style={{
          marginTop: espaco.padrao,
          minHeight: 52,
          justifyContent: "center",
          alignItems: "center",
          borderWidth: borda.padrao,
          borderColor: cor.ink,
          borderRadius: raio.pequeno,
          backgroundColor: salvando ? cor.disabledBg : cor.red,
        }}
      >
        <Text
          style={{
            fontFamily: familias.corpoExtrabold,
            fontSize: 16,
            color: salvando ? cor.muted : cor.sobreRed,
          }}
        >
          {salvando ? "Salvando…" : "Adicionar à estante"}
        </Text>
      </Pressable>

      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 }}>
        Salva no aparelho na hora. Sobe sozinho quando houver rede.
      </Text>
    </Tela>
  );
}

function Chip({
  rotulo,
  ativo,
  corAtiva,
  aoTocar,
}: {
  rotulo: string;
  ativo: boolean;
  corAtiva?: string;
  aoTocar: () => void;
}) {
  const { cor } = useTema();

  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityState={{ selected: ativo }}
      style={{
        minHeight: 44,
        justifyContent: "center",
        borderWidth: borda.padrao,
        borderColor: cor.ink,
        borderRadius: raio.pilula,
        paddingHorizontal: espaco.folgado,
        backgroundColor: ativo ? (corAtiva ?? cor.ink) : cor.surface,
      }}
    >
      <Text
        style={{
          fontFamily: familias.corpoExtrabold,
          fontSize: 13,
          color: ativo ? (corAtiva ? cor.sobreStatus : cor.paper) : cor.ink,
        }}
      >
        {rotulo}
      </Text>
    </Pressable>
  );
}

// ---------- o erro fica colado no campo, e não num alerta ----------
// Um alerta some ao ser fechado e leva junto a informação de ONDE está o
// problema. A borda vermelha e a frase embaixo ficam até a pessoa corrigir.
function Campo({
  valor,
  aoMudar,
  rotulo,
  dica,
  erro,
  autoFocus,
}: {
  valor: string;
  aoMudar: (t: string) => void;
  rotulo: string;
  dica?: string;
  erro: string | null;
  autoFocus?: boolean;
}) {
  const { cor } = useTema();

  return (
    <View style={{ gap: espaco.respiro }}>
      <TextInput
        value={valor}
        onChangeText={aoMudar}
        placeholder={dica}
        placeholderTextColor={cor.muted}
        accessibilityLabel={rotulo}
        autoFocus={autoFocus}
        style={{
          minHeight: 48,
          borderWidth: erro ? borda.enfase : borda.padrao,
          borderColor: erro ? cor.red : cor.ink,
          borderRadius: raio.pequeno,
          backgroundColor: cor.surface,
          paddingHorizontal: espaco.padrao,
          fontFamily: familias.corpo,
          fontSize: tipografia.corpo.tamanho,
          color: cor.ink,
        }}
      />
      {erro ? (
        <Text
          accessibilityRole="alert"
          style={{ fontSize: tipografia.meta.tamanho, color: cor.red }}
        >
          {erro}
        </Text>
      ) : null}
    </View>
  );
}

function Linha({
  rotulo,
  valor,
  aoMudar,
  dica,
  erro,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (t: string) => void;
  dica?: string;
  erro: string | null;
}) {
  const { cor } = useTema();

  return (
    <View style={{ gap: espaco.respiro }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: espaco.apertado }}>
        <Text style={{ flex: 1, fontSize: tipografia.meta.tamanho, color: cor.muted }}>
          {rotulo}
        </Text>
        <TextInput
          value={valor}
          onChangeText={aoMudar}
          keyboardType="numeric"
          placeholder={dica}
          placeholderTextColor={cor.muted}
          accessibilityLabel={rotulo}
          style={{
            minWidth: 80,
            minHeight: 44,
            textAlign: "center",
            borderWidth: erro ? borda.enfase : borda.padrao,
            borderColor: erro ? cor.red : cor.ink,
            borderRadius: raio.pequeno,
            backgroundColor: cor.surface,
            fontFamily: familias.contador,
            fontSize: 16,
            color: cor.ink,
          }}
        />
      </View>
      {erro ? (
        <Text
          accessibilityRole="alert"
          style={{ fontSize: tipografia.meta.tamanho, color: cor.red }}
        >
          {erro}
        </Text>
      ) : null}
    </View>
  );
}
