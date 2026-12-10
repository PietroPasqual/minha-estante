import * as Crypto from "expo-crypto";
import * as Haptics from "expo-haptics";
import { Stack } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

import { Cartao } from "@/componentes/Cartao";
import { Esqueleto } from "@/componentes/Esqueleto";
import { AvisoDoFormulario } from "@/componentes/Formulario";
import { Interruptor } from "@/componentes/Interruptor";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { local } from "@/dados/local";
import { useUserId } from "@/dados/useUserId";
import { useTema } from "@/design/tema";
import { borda, espaco, familias, raio, tipografia } from "@/design/tokens";
import {
  AVISO_DO_LINK_ANTIGO,
  FRASES,
  chaveDoAvisoDoLinkAntigo,
  fraseDaFalha,
  linkDaEstante,
  type AcaoDoLink,
  type EstantePublica,
} from "@/nucleo/compartilhar";
import { fonteDoLink } from "@/recursos/compartilhar/contexto";
import {
  definirEstantePublica,
  girarLink,
  lerEstantePublica,
} from "@/recursos/compartilhar/estantePublica";
import { compartilharLink } from "@/recursos/compartilhar/folha";
import { registrar } from "@/seguranca/logger";

// ---------- a estante pública (Passo 9j, ADR 0036) ----------
// O `EstantePublicaCard` da web como tela: ligar e desligar o link só de
// leitura, mandá-lo pela folha de compartilhar do sistema e gerar um novo.
//
// O que a tela mostra é sempre o que o servidor respondeu. Uma gravação que
// falha é seguida de uma releitura: a resposta pode ter se perdido DEPOIS
// de o banco gravar, e só a releitura sabe. Se nem ela responde, os
// controles somem e a tela pede para tentar de novo — mostrar "Desativada"
// sem saber seria a pior mentira possível aqui.
type Aviso = { texto: string; erro: boolean };

export default function Compartilhar() {
  const { cor } = useTema();
  const userId = useUserId();
  const [estado, setEstado] = useState<EstantePublica | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroDeLeitura, setErroDeLeitura] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [confirmandoGiro, setConfirmandoGiro] = useState(false);
  // Começa como visto: o aviso só aparece depois que a marca do aparelho
  // disse que não foi — e não pisca na tela de quem já dispensou.
  const [avisoVisto, setAvisoVisto] = useState(true);
  const textoMenor = { fontSize: tipografia.meta.tamanho, color: cor.muted, lineHeight: 20 };

  // A leitura e o que fazer com cada resposta, separados: o efeito da
  // abertura só pode mexer no estado DEPOIS da resposta, e com a tela viva.
  const leu = useCallback((novo: EstantePublica) => {
    setEstado(novo);
    setErroDeLeitura(null);
  }, []);
  const naoLeu = useCallback((erro: unknown) => {
    registrar.aviso("não deu para ler a estante pública", erro);
    setEstado(null);
    setErroDeLeitura(fraseDaFalha("ler", erro as Error));
  }, []);
  const ler = (id: string) => lerEstantePublica(fonteDoLink(), id).then(leu, naoLeu);

  useEffect(() => {
    if (!userId) return undefined;
    let viva = true;
    void lerEstantePublica(fonteDoLink(), userId)
      .then(
        (novo) => viva && leu(novo),
        (erro: unknown) => viva && naoLeu(erro)
      )
      .finally(() => {
        if (viva) setCarregando(false);
      });
    void local
      .ler(chaveDoAvisoDoLinkAntigo(userId))
      .then((v) => {
        if (viva) setAvisoVisto(v === "1");
      })
      .catch((erro) => {
        // sem a marca, o aviso aparece: errar para o lado de avisar é barato
        registrar.aviso("não deu para ler a marca do aviso do link", erro);
        if (viva) setAvisoVisto(false);
      });
    return () => {
      viva = false;
    };
  }, [userId, leu, naoLeu]);

  const tentarDeNovo = async () => {
    if (!userId) return;
    setCarregando(true);
    setAviso(null);
    await ler(userId);
    setCarregando(false);
  };

  // Uma gravação: o que ela devolve vira a tela; a falha vira frase e
  // releitura.
  const gravar = async (
    acao: Exclude<AcaoDoLink, "ler">,
    fazer: (id: string) => Promise<EstantePublica>,
    sucesso: (novo: EstantePublica) => string
  ) => {
    if (!userId || ocupado) return;
    setOcupado(true);
    setAviso(null);
    try {
      const novo = await fazer(userId);
      setEstado(novo);
      setAviso({ texto: sucesso(novo), erro: false });
      void Haptics.selectionAsync();
    } catch (erro) {
      registrar.aviso(`a estante pública não conseguiu ${acao}`, erro);
      setAviso({ texto: fraseDaFalha(acao, erro as Error), erro: true });
      await ler(userId);
    } finally {
      setOcupado(false);
    }
  };

  const alternar = (ligar: boolean) =>
    void gravar(
      "alterar",
      (id) => definirEstantePublica(fonteDoLink(), id, ligar),
      (novo) => (novo.ligada ? FRASES.ligada : FRASES.desligada)
    );

  // Duas etapas, como na web: a ação não tem volta — o endereço antigo
  // morre na hora, e ele pode estar no grupo de alguém.
  const girar = () => {
    if (!confirmandoGiro) {
      setConfirmandoGiro(true);
      return;
    }
    setConfirmandoGiro(false);
    void gravar(
      "girar",
      (id) => girarLink(fonteDoLink(), id, Crypto.randomUUID()),
      () => FRASES.girado
    );
  };

  const compartilhar = async (link: string) => {
    setAviso(null);
    if ((await compartilharLink(link)) === "falhou") {
      setAviso({ texto: FRASES.folhaFalhou, erro: true });
    }
  };

  const dispensarAviso = () => {
    setAvisoVisto(true);
    if (!userId) return;
    void local.gravar(chaveDoAvisoDoLinkAntigo(userId), "1").catch((erro) => {
      // escondido nesta visita; sem a marca, ele volta na próxima — e só isso
      registrar.aviso("não deu para guardar a marca do aviso do link", erro);
    });
  };

  const link = estado ? linkDaEstante(estado.shareId) : null;

  const botao = (
    rotulo: string,
    aoTocar: () => void,
    {
      principal = false,
      desligado = false,
      dica,
    }: { principal?: boolean; desligado?: boolean; dica?: string } = {}
  ) => (
    <Pressable
      onPress={aoTocar}
      disabled={desligado}
      accessibilityRole="button"
      accessibilityState={{ disabled: desligado }}
      accessibilityHint={dica}
      style={{
        minHeight: 48,
        borderWidth: borda.padrao,
        borderColor: principal ? (desligado ? cor.disabledBg : cor.red) : cor.ink,
        borderRadius: raio.medio,
        overflow: "hidden",
      }}
    >
      {({ pressed }) => (
        <View
          testID={`fundo-de-${rotulo}`}
          style={{
            flex: 1,
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: espaco.folgado,
            backgroundColor: principal
              ? desligado
                ? cor.disabledBg
                : cor.red
              : pressed
                ? cor.surface2
                : cor.surface,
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
      <Stack.Screen options={{ title: "Estante pública" }} />
      <Tela titulo="Estante pública" contentContainerStyle={{ paddingBottom: espaco.bloco }}>
        {/* O que o link entrega é o que a `estante_publica` do banco devolve
            — inclusive o link de leitura, que a página da web não desenha
            mas a resposta traz. Dizer menos do que vai seria pior. */}
        <Text style={{ fontSize: tipografia.corpo.tamanho, color: cor.ink, lineHeight: 24 }}>
          Um link só de leitura para a sua estante. Quem tiver o endereço vê, sem precisar de conta,
          o seu nome e as obras que não estão arquivadas: capa, nome, status, progresso, nota,
          favoritas, tags, pastas e o link de onde você lê. A anotação privada e a resenha não vão.
        </Text>

        {carregando ? (
          <View accessible accessibilityLabel="Carregando" style={{ gap: espaco.padrao }}>
            <Esqueleto altura={76} arredondamento={raio.medio} />
            <Esqueleto largura="35%" altura={20} arredondamento={raio.pequeno} />
            <Esqueleto altura={52} arredondamento={raio.pequeno} />
          </View>
        ) : null}

        {!carregando && erroDeLeitura ? (
          <View style={{ gap: espaco.apertado }}>
            <AvisoDoFormulario texto={erroDeLeitura} erro />
            <View style={{ flexDirection: "row" }}>
              {botao("Tentar de novo", () => void tentarDeNovo())}
            </View>
          </View>
        ) : null}

        {!carregando && estado ? (
          <>
            <Cartao>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: espaco.apertado,
                  padding: espaco.padrao,
                }}
              >
                <View style={{ flex: 1, gap: espaco.respiro, alignItems: "flex-start" }}>
                  <Text style={{ fontFamily: familias.corpoBold, fontSize: 15, color: cor.ink }}>
                    Estante pública
                  </Text>
                  <View
                    testID="selo-da-estante-publica"
                    style={{
                      borderWidth: borda.fina,
                      borderColor: estado.ligada ? cor.green : cor.contorno,
                      borderRadius: raio.pequeno,
                      paddingHorizontal: espaco.apertado,
                      paddingVertical: 2,
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: tipografia.rotulo.familia,
                        fontSize: tipografia.rotulo.tamanho,
                        lineHeight: tipografia.rotulo.entrelinha,
                        letterSpacing: tipografia.rotulo.espacamento,
                        textTransform: "uppercase",
                        color: estado.ligada ? cor.green : cor.muted,
                      }}
                    >
                      {estado.ligada ? "Ativada" : "Desativada"}
                    </Text>
                  </View>
                </View>
                <Interruptor
                  value={estado.ligada}
                  onValueChange={alternar}
                  disabled={ocupado}
                  accessibilityLabel="Estante pública"
                />
              </View>
            </Cartao>

            {!avisoVisto && link ? (
              <View
                style={{
                  borderWidth: borda.padrao,
                  borderColor: cor.ink,
                  borderLeftWidth: 8,
                  borderLeftColor: cor.red,
                  borderRadius: raio.pequeno,
                  backgroundColor: cor.surface,
                  padding: espaco.padrao,
                  gap: espaco.apertado,
                }}
              >
                <Text style={{ fontSize: tipografia.meta.tamanho, color: cor.ink, lineHeight: 20 }}>
                  {AVISO_DO_LINK_ANTIGO}
                </Text>
                <View style={{ flexDirection: "row" }}>{botao("Entendi", dispensarAviso)}</View>
              </View>
            ) : null}

            {estado.ligada && link ? (
              <>
                <TituloDeSecao>O link</TituloDeSecao>
                {/* Selecionável: é o caminho de copiar quando a folha do
                    sistema não abre — o app não tem área de transferência
                    própria (seria uma dependência nova). */}
                <Text
                  selectable
                  accessibilityLabel="Link da estante pública"
                  style={{
                    fontFamily: familias.corpoSemibold,
                    fontSize: tipografia.meta.tamanho,
                    color: cor.ink,
                    borderWidth: borda.fina,
                    borderColor: cor.contorno,
                    borderRadius: raio.pequeno,
                    paddingHorizontal: espaco.padrao,
                    paddingVertical: espaco.apertado + espaco.respiro,
                    backgroundColor: cor.surface2,
                  }}
                >
                  {link}
                </Text>
                <View style={{ flexDirection: "row" }}>
                  {botao("Compartilhar", () => void compartilhar(link), {
                    principal: true,
                    dica: "Abre a folha de compartilhar do aparelho com o link",
                  })}
                </View>
              </>
            ) : null}

            {!estado.ligada ? (
              <Text style={textoMenor}>
                Desativada, o link não abre para ninguém. Ativar de novo reabre o mesmo endereço.
              </Text>
            ) : null}

            {/* Girar não depende do interruptor (a web aprendeu isso): quem
                está com a estante desligada é justamente quem pode trocar o
                token ANTES de a porta abrir. */}
            {estado.shareId ? (
              <>
                <TituloDeSecao>Trocar o link</TituloDeSecao>
                <Text style={textoMenor}>
                  Se o link foi parar onde não devia, gere outro: o endereço atual para de funcionar
                  na hora, para todo mundo que o recebeu.
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: espaco.apertado }}>
                  {botao(
                    confirmandoGiro
                      ? "Confirmar? O link atual para de funcionar"
                      : "Gerar novo link",
                    girar,
                    { principal: confirmandoGiro, desligado: ocupado }
                  )}
                  {confirmandoGiro
                    ? botao("Cancelar", () => setConfirmandoGiro(false), { desligado: ocupado })
                    : null}
                </View>
              </>
            ) : null}
          </>
        ) : null}

        {ocupado ? <ActivityIndicator color={cor.ink} accessibilityLabel="Salvando" /> : null}

        {aviso ? (
          <View accessibilityLiveRegion="polite">
            <AvisoDoFormulario texto={aviso.texto} erro={aviso.erro} />
          </View>
        ) : null}
      </Tela>
    </>
  );
}
