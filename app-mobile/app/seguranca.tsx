import { Stack } from "expo-router";
import { useRef, useState } from "react";
import { Text, View } from "react-native";

import { Cartao } from "@/componentes/Cartao";
import { Confirmacao } from "@/componentes/Confirmacao";
import { AvisoDoFormulario, BotaoDeAcao, Campo } from "@/componentes/Formulario";
import { Tela, TituloDeSecao } from "@/componentes/Tela";
import { useSessao } from "@/dados/useSessao";
import { useTema } from "@/design/tema";
import { espaco, tipografia } from "@/design/tokens";
import { DICA_SENHA } from "@/nucleo/auth/senha";
import { sairDosOutrosAparelhos, trocarSenha } from "@/recursos/perfil/conta";
import { clienteDaConta } from "@/recursos/perfil/contexto";

// ---------- Segurança (Passo 16n, ADR 0068) ----------
// O `PainelSeguranca` do site: trocar a senha (com a atual conferida
// antes) e sair de todos os OUTROS aparelhos.
type Aviso = { texto: string; erro: boolean } | null;

export default function Seguranca() {
  const { cor } = useTema();
  const { email } = useSessao();
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [nova2, setNova2] = useState("");
  const [trocando, setTrocando] = useState(false);
  const [avisoDaSenha, setAvisoDaSenha] = useState<Aviso>(null);
  const [saindo, setSaindo] = useState(false);
  const [avisoDosOutros, setAvisoDosOutros] = useState<Aviso>(null);
  const [perguntando, setPerguntando] = useState(false);
  const emCurso = useRef(false);

  const fraco = { fontSize: tipografia.meta.tamanho, lineHeight: 20, color: cor.muted };

  const trocar = async () => {
    if (emCurso.current) return;
    emCurso.current = true;
    setTrocando(true);
    setAvisoDaSenha(null);
    try {
      const { erro } = await trocarSenha(clienteDaConta(), email, atual, nova, nova2);
      if (erro) {
        setAvisoDaSenha({ texto: erro, erro: true });
      } else {
        // Limpos: numa segunda troca, a "atual" já seria a velha.
        setAtual("");
        setNova("");
        setNova2("");
        setAvisoDaSenha({
          texto: "Senha trocada. Use a nova na próxima vez que entrar.",
          erro: false,
        });
      }
    } finally {
      emCurso.current = false;
      setTrocando(false);
    }
  };

  // A pergunta é a `Confirmacao` do app, e não o Alert do sistema.
  const confirmarSaida = () => setPerguntando(true);

  const sairDosOutros = async () => {
    setSaindo(true);
    setAvisoDosOutros(null);
    const erro = await sairDosOutrosAparelhos(clienteDaConta());
    setSaindo(false);
    setAvisoDosOutros(
      erro
        ? { texto: erro, erro: true }
        : { texto: "Pronto: os outros aparelhos saem em até uma hora.", erro: false }
    );
  };

  const podeTrocar = Boolean(atual && nova && nova2);

  return (
    <Tela titulo="Segurança">
      <Stack.Screen options={{ title: "Segurança" }} />
      <TituloDeSecao>Trocar a senha</TituloDeSecao>
      <View style={{ gap: espaco.folgado }}>
        <Campo
          rotulo="Senha atual"
          value={atual}
          onChangeText={setAtual}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="current-password"
          editable={!trocando}
        />
        <Campo
          rotulo="Senha nova"
          dica={DICA_SENHA}
          value={nova}
          onChangeText={setNova}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          editable={!trocando}
        />
        <Campo
          rotulo="Repita a senha nova"
          value={nova2}
          onChangeText={setNova2}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
          editable={!trocando}
        />
        <AvisoDoFormulario texto={avisoDaSenha?.texto ?? null} erro={avisoDaSenha?.erro ?? false} />
        <BotaoDeAcao
          rotulo="Trocar a senha"
          aoTocar={() => void trocar()}
          ocupado={trocando}
          desligado={!podeTrocar}
        />
      </View>

      <TituloDeSecao>Outros aparelhos</TituloDeSecao>
      <Cartao>
        <View style={{ padding: espaco.padrao, gap: espaco.padrao }}>
          <Text style={fraco}>
            Perdeu um celular ou entrou num computador que não é seu? Isto tira a conta de todos os
            outros lugares. Este aparelho continua dentro.
          </Text>
          <AvisoDoFormulario
            texto={avisoDosOutros?.texto ?? null}
            erro={avisoDosOutros?.erro ?? false}
          />
          <BotaoDeAcao
            rotulo="Sair de todos os outros aparelhos"
            discreto
            ocupado={saindo}
            aoTocar={confirmarSaida}
          />
        </View>
      </Cartao>

      <Confirmacao
        visivel={perguntando}
        titulo="Sair dos outros aparelhos?"
        texto="Todos os outros celulares e navegadores desta conta saem em até uma hora. Este aparelho continua dentro. O que ainda não subiu de lá se perde."
        rotuloDaAcao="Sair dos outros"
        aoConfirmar={() => {
          setPerguntando(false);
          void sairDosOutros();
        }}
        aoCancelar={() => setPerguntando(false)}
      />
    </Tela>
  );
}
