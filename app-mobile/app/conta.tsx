import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { AbasDoPerfil } from "@/componentes/CartoesDoPerfil";
import { Confirmacao } from "@/componentes/Confirmacao";
import {
  IconeBaixar,
  IconeBrilho,
  IconeCadeado,
  IconeCaixa,
  IconeChevronDir,
  IconeCompartilhar,
  IconeGuia,
  IconeLapis,
  IconeLixeira,
  IconeOlho,
  IconePessoa,
  IconeSair,
  IconeTV,
} from "@/componentes/Icones";
import { CategoriaDeConfig, LinhaDeMenu } from "@/componentes/Lista";
import { Tela } from "@/componentes/Tela";
import { useSessao } from "@/dados/useSessao";
import { useTema } from "@/design/tema";
import { tom } from "@/design/tom";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import { clienteDeAuth, faxinaDeSaida } from "@/recursos/auth/contexto";
import { disponivel as streamingsDisponivel } from "@/recursos/assistindo/nativo";
import { avisoDePendencias, sair } from "@/recursos/auth/servico";
import { registrar } from "@/seguranca/logger";
import { obterFila } from "@/sync/contexto";

export default function Conta() {
  const { cor } = useTema();
  const router = useRouter();
  const { userId, email } = useSessao();
  const [pendencia, setPendencia] = useState<string | null>(null);
  const [saindo, setSaindo] = useState(false);
  const [perguntando, setPerguntando] = useState(false);
  // A trava é uma referência (ADR 0041 e 0050): o "Sair" da confirmação
  // guarda o `saindo` de quando ela abriu.
  const emCurso = useRef(false);
  // Todas fechadas ao abrir: o índice cabe numa olhada.
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(new Set());
  const alternar = (id: string) =>
    setAbertas((a) => {
      const nova = new Set(a);
      if (nova.has(id)) nova.delete(id);
      else nova.add(id);
      return nova;
    });

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      void obterFila()
        .then((fila) => fila.diagnostico(userId))
        .then((d) => setPendencia(avisoDePendencias(d)))
        .catch((erro) => registrar.aviso("não deu para ler a fila", erro));
    }, [userId])
  );

  // A pergunta é a `Confirmacao` do app, e não o Alert do sistema.
  const confirmarSaida = () => setPerguntando(true);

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
            overflow: "hidden",
          }}
        >
          {({ pressed }) => (
            <View
              testID="conteudo-da-pendencia"
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: espaco.apertado,
                paddingVertical: espaco.padrao,
                paddingHorizontal: 14,
                opacity: pressed ? 0.8 : 1,
              }}
            >
              <Text
                style={{
                  flex: 1,
                  fontSize: tipografia.meta.tamanho,
                  color: cor.ink,
                  lineHeight: 20,
                }}
              >
                {pendencia}
              </Text>
              <View
                testID="seta-da-pendencia"
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <IconeChevronDir tamanho={18} cor={cor.ink} />
              </View>
            </View>
          )}
        </Pressable>
      ) : null}

      {/* ---------- as categorias do site (Passo 16n, ADR 0068) ----------
          As Configurações do site são um índice de categorias, cada uma
          com a frase do que tem dentro; aqui elas abrem no lugar. A
          Privacidade é o 12d (ADR 0040), a estante pública o 9j (ADR
          0036), importar o 9i (ADR 0035), a Aparência o 12i (ADR 0045) e o
          Sobre o 12k (ADR 0047). Notificações não entrou: o app ainda não
          manda aviso nenhum. */}
      <CategoriaDeConfig
        titulo="Sua conta"
        resumo={email ? `Entrou como ${email}` : "Nome, @nick e bio. Apagar a conta."}
        icone={IconePessoa}
        corDoIcone={cor.red}
        aberta={abertas.has("conta")}
        aoAlternar={() => alternar("conta")}
      >
        <LinhaDeMenu
          rotulo="Editar nome, @nick e bio"
          detalhe="Como você aparece para os outros"
          dica="Abre o nome, o @nick e a bio para editar"
          icone={IconeLapis}
          aoTocar={() => router.push("/editar-conta")}
        />
        <LinhaDeMenu
          rotulo="Apagar a minha conta"
          detalhe="A conta e tudo nela, sem volta"
          dica="Mostra o que vai embora e pede a senha antes de apagar"
          icone={IconeLixeira}
          aoTocar={() => router.push("/apagar-conta")}
        />
      </CategoriaDeConfig>

      <CategoriaDeConfig
        titulo="Segurança"
        resumo="Troque sua senha e saia dos outros aparelhos."
        icone={IconeCadeado}
        aberta={abertas.has("seguranca")}
        aoAlternar={() => alternar("seguranca")}
      >
        <LinhaDeMenu
          rotulo="Senha e aparelhos"
          detalhe="Trocar a senha, sair dos outros aparelhos"
          dica="Troca a senha e tira a conta dos outros aparelhos"
          icone={IconeCadeado}
          aoTocar={() => router.push("/seguranca")}
        />
      </CategoriaDeConfig>

      <CategoriaDeConfig
        titulo="Privacidade"
        resumo="Quem vê seu perfil e sua estante, bloqueados e o link público."
        icone={IconeOlho}
        corDoIcone={cor.blue}
        aberta={abertas.has("privacidade")}
        aoAlternar={() => alternar("privacidade")}
      >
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
        <LinhaDeMenu
          rotulo="Estante pública (link só de leitura)"
          detalhe="Liga, desliga e manda o link"
          dica="Liga, desliga e manda o link só de leitura da sua estante"
          icone={IconeCompartilhar}
          corDoIcone={cor.social}
          aoTocar={() => router.push("/compartilhar")}
        />
      </CategoriaDeConfig>

      {/* Preferência do aparelho, e não da conta (ADR 0045). */}
      <CategoriaDeConfig
        titulo="Aparência"
        resumo="Tema deste aparelho, a moldura, as cores do perfil e o status."
        icone={IconeBrilho}
        // O dourado cheio não passa 3:1 sobre o próprio tom no claro; a
        // tinta dourada da nota, sim.
        corDoIcone={cor.badgeRatingInk}
        aberta={abertas.has("aparencia")}
        aoAlternar={() => alternar("aparencia")}
      >
        <LinhaDeMenu
          rotulo="Tema"
          detalhe="Do sistema, claro ou escuro"
          dica="Escolhe o tema: do sistema, claro ou escuro"
          icone={IconeBrilho}
          corDoIcone={cor.badgeRatingInk}
          aoTocar={() => router.push("/aparencia")}
        />
        {/* A moldura, as cores e o status são da conta, e não do aparelho:
            vão para o servidor (Passo 16o, ADR 0069). */}
        <LinhaDeMenu
          rotulo="Moldura, cores e status"
          detalhe="Como os outros veem você"
          dica="Troca a moldura, a cor do perfil e o status"
          icone={IconeBrilho}
          corDoIcone={cor.badgeRatingInk}
          aoTocar={() => router.push("/personalizar")}
        />
      </CategoriaDeConfig>

      {/* O que está passando nos streamings (ADR 0076): só no Android, onde
          o módulo de sessões de mídia existe. Sem esta entrada a tela só
          abria pelo link estanty://assistindo. */}
      {streamingsDisponivel ? (
        <CategoriaDeConfig
          titulo="Streamings"
          resumo="Marcar na estante o episódio ou filme que você assiste."
          icone={IconeTV}
          corDoIcone={cor.red}
          aberta={abertas.has("streamings")}
          aoAlternar={() => alternar("streamings")}
        >
          <LinhaDeMenu
            rotulo="Assistindo agora"
            detalhe="Netflix, HBO Max, Disney+ e Crunchyroll"
            dica="Mostra o que está tocando nos streamings e marca na estante"
            icone={IconeTV}
            corDoIcone={cor.red}
            aoTocar={() => router.push("/assistindo")}
          />
        </CategoriaDeConfig>
      ) : null}

      <CategoriaDeConfig
        titulo="Seus dados"
        resumo="Backup, exportar e importar do AniList."
        icone={IconeCaixa}
        corDoIcone={cor.purple}
        aberta={abertas.has("dados")}
        aoAlternar={() => alternar("dados")}
      >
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
      </CategoriaDeConfig>

      <CategoriaDeConfig
        titulo="Sobre"
        resumo="Versão, termos, privacidade e suporte."
        icone={IconeGuia}
        aberta={abertas.has("sobre")}
        aoAlternar={() => alternar("sobre")}
      >
        <LinhaDeMenu
          rotulo="Versão, termos, privacidade e suporte"
          dica="Mostra a versão, os Termos, a Política de privacidade e o suporte"
          icone={IconeGuia}
          aoTocar={() => router.push("/sobre")}
        />
      </CategoriaDeConfig>

      <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 }}>
        Sair apaga só a sessão deste aparelho: a estante e o que ainda não subiu continuam aqui.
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

      <Confirmacao
        visivel={perguntando}
        titulo="Sair da conta?"
        texto={[
          "A estante deste aparelho continua salva e volta quando você entrar de novo nesta conta.",
          pendencia,
        ]
          .filter(Boolean)
          .join("\n\n")}
        rotuloDaSaida="Ficar"
        rotuloDaAcao="Sair"
        aoConfirmar={() => {
          setPerguntando(false);
          void executarSaida();
        }}
        aoCancelar={() => setPerguntando(false)}
      />
    </Tela>
  );
}
