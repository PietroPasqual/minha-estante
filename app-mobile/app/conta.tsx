import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Text, View } from "react-native";

import { AbasDoPerfil } from "@/componentes/CartoesDoPerfil";
import {
  IconeBaixar,
  IconeBrilho,
  IconeCadeado,
  IconeCaixa,
  IconeCompartilhar,
  IconeGuia,
  IconeLixeira,
  IconeOlho,
  IconeSair,
} from "@/componentes/Icones";
import { Cartao } from "@/componentes/Cartao";
import { GrupoDeLinhas, LinhaDeMenu } from "@/componentes/Lista";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useSessao } from "@/dados/useSessao";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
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
    // ---------- as Configurações são a outra aba do Perfil (Passo 16e, ADR 0060) ----------
    // Como no site: "Perfil | Configurações" no alto das duas. A linha
    // "Nível, título e insígnias" saiu daqui: o título e as insígnias moram
    // no Perfil, que a pessoa do topo abre.
    <Tela titulo="Configurações">
      <AbasDoPerfil ativa="config" />
      <Cartao>
        <View style={{ padding: espaco.padrao, gap: espaco.respiro }}>
          <Text
            style={{
              fontFamily: familias.corpoBold,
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
      </Cartao>

      {pendencia ? (
        <Pressable
          onPress={() => router.push("/sincronizacao")}
          accessibilityRole="button"
          accessibilityLabel={`${pendencia} Abrir diagnóstico.`}
          style={{
            borderWidth: borda.padrao,
            borderColor: tom(cor.gold, 0.4),
            borderRadius: raio.medio,
            backgroundColor: tom(cor.gold, 0.1),
            paddingVertical: espaco.padrao,
            paddingHorizontal: 14,
          }}
        >
          <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.ink, lineHeight: 20 }}>
            {pendencia}
          </Text>
        </Pressable>
      ) : null}

      {/* ---------- a privacidade (Passo 12d, ADR 0040) ---------- */}
      <TituloDeSecao>Privacidade</TituloDeSecao>
      <GrupoDeLinhas>
        <LinhaDeMenu
          rotulo="Quem vê o seu perfil e a sua estante"
          detalhe="Perfil, estante e nível"
          dica="Escolhe quem vê o seu perfil, a sua estante e o seu nível"
          icone={IconeOlho}
          corDoIcone={cor.blue}
          aoTocar={() => router.push("/privacidade")}
        />
        <LinhaDeMenu
          rotulo="Bloqueados"
          detalhe="Quem não vê nada seu"
          dica="Mostra quem você bloqueou, e desbloqueia"
          icone={IconeCadeado}
          aoTocar={() => router.push("/bloqueados")}
        />
      </GrupoDeLinhas>

      {/* ---------- a estante pública (Passo 9j, ADR 0036) ----------
          Na web, o cartão mora em Configurações → Privacidade. */}
      <TituloDeSecao>Compartilhar</TituloDeSecao>
      <GrupoDeLinhas>
        <LinhaDeMenu
          rotulo="Estante pública (link só de leitura)"
          detalhe="Liga, desliga e manda o link"
          dica="Liga, desliga e manda o link só de leitura da sua estante"
          icone={IconeCompartilhar}
          corDoIcone={cor.social}
          aoTocar={() => router.push("/compartilhar")}
        />
      </GrupoDeLinhas>

      {/* ---------- importar (Passo 9i, ADR 0035) ----------
          O lugar da web é "Seus dados", no perfil; aqui, a Conta. */}
      <TituloDeSecao>Seus dados</TituloDeSecao>
      <GrupoDeLinhas>
        <LinhaDeMenu
          rotulo="Importar lista do AniList"
          detalhe="Com prévia antes de salvar"
          dica="Traz a sua lista do AniList, com prévia antes de salvar"
          icone={IconeBaixar}
          corDoIcone={cor.purple}
          aoTocar={() => router.push("/importar")}
        />
        <LinhaDeMenu
          rotulo="Dados e backup"
          detalhe="Exportar, importar um backup, baixar tudo"
          dica="Exporta a estante, importa um backup e exporta todos os seus dados"
          icone={IconeCaixa}
          aoTocar={() => router.push("/dados")}
        />
      </GrupoDeLinhas>

      {/* ---------- a Aparência (Passo 12i, ADR 0045) ----------
          Preferência do aparelho, e não da conta: fica separada das
          seções acima, que vão para o servidor. */}
      <TituloDeSecao>Este aparelho</TituloDeSecao>
      <GrupoDeLinhas>
        <LinhaDeMenu
          rotulo="Aparência"
          detalhe="Do sistema, claro ou escuro"
          dica="Escolhe o tema: do sistema, claro ou escuro"
          icone={IconeBrilho}
          // O dourado cheio não passa 3:1 sobre o próprio tom no claro; a
          // tinta dourada da nota, sim.
          corDoIcone={cor.badgeRatingInk}
          aoTocar={() => router.push("/aparencia")}
        />
      </GrupoDeLinhas>

      {/* ---------- o "Sobre" (Passo 12k, ADR 0047) ---------- */}
      <TituloDeSecao>Sobre</TituloDeSecao>
      <GrupoDeLinhas>
        <LinhaDeMenu
          rotulo="Versão, termos, privacidade e suporte"
          dica="Mostra a versão, os Termos, a Política de privacidade e o suporte"
          icone={IconeGuia}
          aoTocar={() => router.push("/sobre")}
        />
      </GrupoDeLinhas>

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
            <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.red }}>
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
        <Text style={{ fontFamily: familias.corpoBold, fontSize: 13, color: cor.muted }}>
          Apagar a minha conta
        </Text>
      </Pressable>
    </Tela>
  );
}
