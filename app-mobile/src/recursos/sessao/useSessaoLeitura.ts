import * as Haptics from "expo-haptics";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

import { maquinaVazia, type Acao, type Maquina, type Passo } from "@/nucleo/sessaoLeitura";
import { obterRepositorio } from "@/recursos/estante/contexto";
import type { Obra } from "@/recursos/estante/repositorio";
import { avisosDoSistema } from "@/recursos/sessao/avisosDoSistema";
import { obterRepositorioDaSessao } from "@/recursos/sessao/contexto";
import { criarControleDaSessao, type ControleDaSessao } from "@/recursos/sessao/controle";
import { PREFERENCIAS_PADRAO, type Preferencias } from "@/recursos/sessao/repositorio";
import { relogioAnda } from "@/recursos/sessao/resumo";
import { registrar } from "@/seguranca/logger";
import { valorDaChave, type DaChave } from "@/nucleo/daSessao";

const TAG_DA_TELA_ACESA = "sessao-leitura";

// O `deactivateKeepAwake` devolve promessa em umas plataformas e lança na
// hora em outras: as duas falhas vão para o mesmo lugar.
function desligarTelaAcesa(aoFalhar: (erro: unknown) => void): void {
  try {
    void Promise.resolve(deactivateKeepAwake(TAG_DA_TELA_ACESA)).catch(aoFalhar);
  } catch (erro) {
    aoFalhar(erro);
  }
}

// ---------- a casca React do controle ----------
// A regra mora em nucleo/sessaoLeitura.ts e a orquestração em controle.ts;
// aqui só há o que precisa de React: o tique de 1 s para redesenhar, o
// foco da tela, a vibração e a tela acesa.
export function useSessaoLeitura(userId: string | null) {
  const [maquina, setMaquina] = useState<Maquina>(maquinaVazia());
  const [agora, setAgora] = useState(() => Date.now());
  const [preferencias, setPreferencias] = useState<Preferencias>(PREFERENCIAS_PADRAO);
  const [aviso, setAviso] = useState<string | null>(null);
  const [permissao, setPermissao] = useState<boolean | null>(null);
  // A obra lida, com o id de que ela é (ver `nucleo/daSessao`).
  const [obraLida, setObraLida] = useState<DaChave<Obra | null> | null>(null);
  const [emFoco, setEmFoco] = useState(false);

  // A obra da sessão: `undefined` é "ainda lendo" (ou sessão nenhuma);
  // `null` é "a obra saiu da estante". Vale só para a obra da sessão de
  // agora (ver `nucleo/daSessao`).
  const obraId = maquina.sessao?.obraId ?? null;
  const obra: Obra | null | undefined = valorDaChave<Obra | null | undefined>(
    obraLida,
    userId && obraId ? obraId : null,
    undefined
  );

  const controle = useRef<ControleDaSessao | null>(null);
  const prefs = useRef(preferencias);
  const nome = useRef<string | null>(null);

  useEffect(() => {
    prefs.current = preferencias;
  }, [preferencias]);
  useEffect(() => {
    nome.current = obra?.name ?? null;
  }, [obra]);

  const absorver = useCallback((passo: Passo) => {
    setMaquina(passo.maquina);
    setAgora(Date.now());
    setPermissao(controle.current?.permissao() ?? null);
    if (passo.aviso) {
      setAviso(passo.aviso);
      if (prefs.current.vibrar) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }
  }, []);

  const despachar = useCallback(
    async (acao: Acao): Promise<Passo | null> => {
      if (!controle.current) return null;
      try {
        const passo = await controle.current.despachar(acao);
        absorver(passo);
        return passo;
      } catch (erro) {
        registrar.erro("a sessão de leitura não aplicou a ação", erro);
        return null;
      }
    },
    [absorver]
  );

  // ---------- a volta à tela relê o SQLite ----------
  // É o que restaura a sessão depois de o app morrer: nada fica só na
  // memória. O tique só existe com a tela em foco; fora dela, o tempo
  // continua certo porque é derivado, e o aviso é do sistema.
  useFocusEffect(
    useCallback(() => {
      if (!userId) return undefined;
      let vivo = true;
      setEmFoco(true);
      void (async () => {
        const repo = await obterRepositorioDaSessao();
        const lidas = await repo.preferencias();
        if (!vivo) return;
        setPreferencias(lidas);
        prefs.current = lidas;
        controle.current ??= criarControleDaSessao({
          repo,
          avisos: avisosDoSistema,
          usuarioId: userId,
          nomeDaObra: () => nome.current,
          comSom: () => prefs.current.som,
        });
        const passo = await controle.current.carregar();
        if (vivo) absorver(passo);
      })().catch((erro) => registrar.erro("não foi possível abrir a sessão de leitura", erro));

      return () => {
        vivo = false;
        setEmFoco(false);
      };
    }, [userId, absorver])
  );

  // ---------- o tique: em foco, e só com algo andando ----------
  // Sem sessão, com ela pausada e sem cronômetro correndo, nenhum número
  // da tela muda: o tique ficaria redesenhando a aba inteira (a mesa com
  // até 12 capas) a cada segundo por nada. Ao voltar a andar, o `agora` é
  // acertado na hora, para o relógio não mostrar o instante de quando
  // parou até o primeiro tique: quem acerta é o `absorver`, a cada passo
  // (a volta à tela, o retomar, o pausar). Pausar congela o relógio no
  // instante certo, e não no do último tique.
  const anda = emFoco && relogioAnda(maquina.sessao);
  useEffect(() => {
    if (!anda) return undefined;
    const tique = setInterval(() => {
      setAgora(Date.now());
      void despachar({ tipo: "reconciliarCronometrosSessao" });
    }, 1000);
    return () => clearInterval(tique);
  }, [anda, despachar]);

  // Trocar de conta é outra sessão: o controle é recriado.
  useEffect(() => {
    controle.current = null;
  }, [userId]);

  // ---------- a obra da sessão, lida da estante ----------
  // O estado muda só no `.then`: mudar no corpo do efeito (o antigo
  // `setObra(undefined)` sem sessão) desenhava a tela duas vezes.
  const recarregarObra = useCallback(
    (): Promise<void> =>
      userId && obraId
        ? obterRepositorio()
            .then((repo) => repo.porId(userId, obraId))
            .then((lida) => setObraLida({ chave: obraId, valor: lida }))
        : Promise.resolve(),
    [userId, obraId]
  );

  useEffect(() => {
    void recarregarObra().catch((erro) => registrar.erro("não foi possível ler a obra", erro));
  }, [recarregarObra]);

  // ---------- tela acesa só no modo escolhido ----------
  // Só com a preferência ligada, a tela em foco e a sessão LENDO: pausada ou
  // em intervalo, a tela pode apagar como sempre.
  const manterAcesa = emFoco && preferencias.telaAcesa && maquina.sessao?.estado === "lendo";
  // Desligar o que nunca foi ligado REJEITA ("has not activated yet"), e
  // ligar pode ser negado pelo sistema. Nenhum dos dois é erro da sessão:
  // a tela só apaga como sempre. Sem o `catch`, era promessa rejeitada solta.
  useEffect(() => {
    const engolir = (erro: unknown) => registrar.aviso("a tela acesa não mudou", erro);
    if (manterAcesa) activateKeepAwakeAsync(TAG_DA_TELA_ACESA).catch(engolir);
    else desligarTelaAcesa(engolir);
    return () => desligarTelaAcesa(engolir);
  }, [manterAcesa]);

  const mudarPreferencia = useCallback(async (chave: keyof Preferencias, valor: boolean) => {
    const repo = await obterRepositorioDaSessao();
    await repo.mudarPreferencia(chave, valor);
    const novas = { ...prefs.current, [chave]: valor };
    prefs.current = novas;
    setPreferencias(novas);
    // O som do aviso é escolhido no agendamento: trocar a preferência
    // reagenda o que já estava marcado.
    if (chave === "som") await controle.current?.reaplicarAvisos();
  }, []);

  return {
    maquina,
    agora,
    obra,
    recarregarObra,
    preferencias,
    mudarPreferencia,
    permissao,
    aviso,
    limparAviso: () => setAviso(null),
    despachar,
  };
}
