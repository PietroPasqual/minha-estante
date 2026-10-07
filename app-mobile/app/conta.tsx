import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";

import {
  IconeBaixar,
  IconeBrilho,
  IconeCadeado,
  IconeCaixa,
  IconeChevronDir,
  IconeCompartilhar,
  IconeGuia,
  IconeLixeira,
  IconeOlho,
  IconePessoa,
  IconeSair,
  type PropsDeIcone,
} from "@/componentes/Icones";
import { Sombra } from "@/componentes/Sombra";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useSessao } from "@/dados/useSessao";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { clienteDeAuth, faxinaDeSaida } from "@/recursos/auth/contexto";
import { avisoDePendencias, sair } from "@/recursos/auth/servico";
import { registrar } from "@/seguranca/logger";
import { obterFila } from "@/sync/contexto";

export default function Conta() {
  const { cor } = useTema();
  const router = useRouter();
  const { userId, email } = useSessao();
  const [pendencia, setPendencia] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);
  // A trava é uma referência (ADR 0041 e 0050): o "Sair" do alerta guarda
  // o `saindo` de quando o alerta abriu.
  const emCurso = useRef(false);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      void obterFila()
        .then((fila) => fila.diagnostico(userId))
        .then((d) => setPendencia(avisoDePendencias(d)))
        .catch((erro) => registrar.aviso("não deu para ler a fila", erro));
    }, [userId])
  );

  const confirmarSaida = () => {
    Alert.alert(
      "Sair da conta?",
      [
        "A estante deste aparelho continua salva e volta quando você entrar de novo nesta conta.",
        pendencia,
      ]
        .filter(Boolean)
        .join("\n\n"),
      [
        { text: "Ficar", style: "cancel" },
        { text: "Sair", style: "destructive", onPress: () => void executarSaida() },
      ]
    );
  };

  const executarSaida = async () => {
    if (emCurso.current) return;
    emCurso.current = true;
    setSaindo(true);
    void Haptics.selectionAsync();
    try {
      const { erro } = await sair(clienteDeAuth(), faxinaDeSaida());
      // ---------- o erro do signOut não impede a saída ----------
      // A sessão já saiu do cofre antes dele. Se a rede falhou, a pessoa
      // está fora do aparelho — que é o que ela pediu — e a sessão do
      // servidor expira sozinha. Prender alguém dentro da conta por causa de
      // uma rede ruim seria o pior resultado possível aqui.
      if (erro) registrar.aviso("o signOut falhou, mas a sessão local já saiu", { erro });
      router.replace("/entrar");
    } catch (erroInesperado) {
      registrar.erro("a saída falhou de um jeito não previsto", erroInesperado);
      emCurso.current = false;
      setSaindo(false);
    }
  };

  return (
    <Tela titulo="Conta">
      <Sombra>
        <View style={{ padding: espaco.padrao, gap: espaco.respiro }}>
          <Text
            style={{
              fontFamily: familias.corpoExtrabold,
              fontSize: tipografia.rotulo.tamanho,
              letterSpacing: 1.1,
              textTransform: "uppercase",
              color: cor.muted,
            }}
          >
            Entrou como
          </Text>
          <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }} selectable>
            {email ?? "—"}
          </Text>
        </View>
      </Sombra>

      {pendencia ? (
        <Pressable
          onPress={() => router.push("/sincronizacao")}
          accessibilityRole="button"
          accessibilityLabel={`${pendencia} Abrir diagnóstico.`}
          style={{
            borderWidth: borda.padrao,
            borderColor: cor.ink,
            borderLeftWidth: 8,
            borderLeftColor: cor.red,
            borderRadius: raio.pequeno,
            backgroundColor: cor.surface,
            padding: espaco.padrao,
          }}
        >
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.ink, lineHeight: 20 }}>
            {pendencia}
          </Text>
        </Pressable>
      ) : null}

      {/* ---------- o perfil (Passo 12c, ADR 0039) ----------
          Na web, o alto da aba Perfil e o cartão das insígnias das
          Configurações. */}
      <TituloDeSecao>Perfil</TituloDeSecao>
      <LinhaDaConta
        rotulo="Nível, título e insígnias"
        dica="Mostra o seu nível e troca o título e as insígnias ao lado do seu nome"
        icone={IconePessoa}
        aoTocar={() => router.push("/perfil")}
      />

      {/* ---------- a privacidade (Passo 12d, ADR 0040) ---------- */}
      <TituloDeSecao>Privacidade</TituloDeSecao>
      <LinhaDaConta
        rotulo="Quem vê o seu perfil e a sua estante"
        dica="Escolhe quem vê o seu perfil, a sua estante e o seu nível"
        icone={IconeOlho}
        aoTocar={() => router.push("/privacidade")}
      />
      <LinhaDaConta
        rotulo="Bloqueados"
        dica="Mostra quem você bloqueou, e desbloqueia"
        icone={IconeCadeado}
        aoTocar={() => router.push("/bloqueados")}
      />

      {/* ---------- a estante pública (Passo 9j, ADR 0036) ----------
          Na web, o cartão mora em Configurações → Privacidade. */}
      <TituloDeSecao>Compartilhar</TituloDeSecao>
      <LinhaDaConta
        rotulo="Estante pública (link só de leitura)"
        dica="Liga, desliga e manda o link só de leitura da sua estante"
        icone={IconeCompartilhar}
        aoTocar={() => router.push("/compartilhar")}
      />

      {/* ---------- importar (Passo 9i, ADR 0035) ----------
          O lugar da web é "Seus dados", no perfil; aqui, a Conta. */}
      <TituloDeSecao>Seus dados</TituloDeSecao>
      <LinhaDaConta
        rotulo="Importar lista do AniList"
        dica="Traz a sua lista do AniList, com prévia antes de salvar"
        icone={IconeBaixar}
        aoTocar={() => router.push("/importar")}
      />
      <LinhaDaConta
        rotulo="Dados e backup"
        dica="Exporta a estante, importa um backup e exporta todos os seus dados"
        icone={IconeCaixa}
        aoTocar={() => router.push("/dados")}
      />

      {/* ---------- a Aparência (Passo 12i, ADR 0045) ----------
          Preferência do aparelho, e não da conta: fica separada das
          seções acima, que vão para o servidor. */}
      <TituloDeSecao>Este aparelho</TituloDeSecao>
      <LinhaDaConta
        rotulo="Aparência"
        dica="Escolhe o tema: do sistema, claro ou escuro"
        icone={IconeBrilho}
        aoTocar={() => router.push("/aparencia")}
      />

      {/* ---------- o "Sobre" (Passo 12k, ADR 0047) ---------- */}
      <TituloDeSecao>Sobre</TituloDeSecao>
      <LinhaDaConta
        rotulo="Versão, termos, privacidade e suporte"
        dica="Mostra a versão, os Termos, a Política de privacidade e o suporte"
        icone={IconeGuia}
        aoTocar={() => router.push("/sobre")}
      />

      <TituloDeSecao>Sair</TituloDeSecao>
      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 }}>
        Sair apaga a sessão deste aparelho. A sua estante, o histórico de leitura e o que ainda não
        subiu continuam aqui, e voltam quando você entrar de novo nesta conta.
      </Text>

      <Pressable
        onPress={confirmarSaida}
        disabled={saindo}
        accessibilityRole="button"
        accessibilityLabel="Sair da conta"
        accessibilityState={{ disabled: saindo, busy: saindo }}
        style={{
          minHeight: 52,
          flexDirection: "row",
          justifyContent: "center",
          alignItems: "center",
          gap: 8,
          borderWidth: borda.padrao,
          borderColor: cor.red,
          borderRadius: raio.pequeno,
          backgroundColor: saindo ? cor.disabledBg : cor.surface,
        }}
      >
        {saindo ? (
          <ActivityIndicator color={cor.red} />
        ) : (
          <>
            {/* O "Sair da conta" do site tem a porta com a seta. */}
            <IconeSair tamanho={18} cor={cor.red} />
            <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 15, color: cor.red }}>
              Sair da conta
            </Text>
          </>
        )}
      </Pressable>

      <TituloDeSecao>Apagar conta</TituloDeSecao>
      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 }}>
        Apagar é diferente de sair: a conta e tudo que está nela vão embora do servidor, e não há
        como recuperar depois — nem por suporte.
      </Text>
      <Pressable
        onPress={() => router.push("/apagar-conta")}
        accessibilityRole="button"
        style={{
          minHeight: 48,
          flexDirection: "row",
          justifyContent: "center",
          alignItems: "center",
          gap: 8,
          borderWidth: borda.padrao,
          borderColor: cor.linha,
          borderRadius: raio.pequeno,
        }}
      >
        <IconeLixeira tamanho={16} cor={cor.muted} />
        <Text style={{ fontFamily: familias.corpoExtrabold, fontSize: 13, color: cor.muted }}>
          Apagar a minha conta
        </Text>
      </Pressable>
    </Tela>
  );
}

// ---------- a linha do menu é a `LinhaConfig` do site (Passo 16d, ADR 0059) ----------
// O ícone à esquerda, o nome, e a ponta de seta que promete outra tela —
// as três peças da linha das Configurações da web, com os mesmos ícones
// (a pessoa do "Sua conta", o olho da "Privacidade", a caixa dos "Seus
// dados", o brilho da "Aparência"). A seta era o "›" de texto. O nome
// acessível é só o rótulo: o ícone e a seta são desenho.
function LinhaDaConta({
  rotulo,
  dica,
  icone: Icone,
  aoTocar,
}: {
  rotulo: string;
  dica: string;
  icone: (props: PropsDeIcone) => React.ReactElement;
  aoTocar: () => void;
}) {
  const { cor } = useTema();
  return (
    <Pressable
      onPress={aoTocar}
      accessibilityRole="button"
      accessibilityLabel={rotulo}
      accessibilityHint={dica}
      style={{
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        gap: espaco.padrao,
        paddingHorizontal: espaco.padrao,
        borderWidth: borda.padrao,
        borderRightWidth: 5,
        borderBottomWidth: 5,
        borderColor: cor.ink,
        borderRadius: raio.medio,
        backgroundColor: cor.surface,
      }}
    >
      <Icone tamanho={20} />
      <Text style={{ flex: 1, fontFamily: familias.corpoExtrabold, fontSize: 15, color: cor.ink }}>
        {rotulo}
      </Text>
      <IconeChevronDir tamanho={18} cor={cor.muted} />
    </Pressable>
  );
}
