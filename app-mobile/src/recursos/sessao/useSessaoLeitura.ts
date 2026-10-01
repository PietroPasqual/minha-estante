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
import { registrar } from "@/seguranca/logger";

const TAG_DA_TELA_ACESA = "sessao-leitura";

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
  const [obra, setObra] = useState<Obra | null | undefined>(undefined);
  const [emFoco, setEmFoco] = useState(false);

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

      const tique = setInterval(() => {
        setAgora(Date.now());
        void despachar({ tipo: "reconciliarCronometrosSessao" });
      }, 1000);
      return () => {
        vivo = false;
        setEmFoco(false);
        clearInterval(tique);
      };
    }, [userId, absorver, despachar])
  );

  // Trocar de conta é outra sessão: o controle é recriado.
  useEffect(() => {
    controle.current = null;
  }, [userId]);

  // ---------- a obra da sessão, lida da estante ----------
  // `undefined` é "ainda lendo"; `null` é "a obra saiu da estante".
  const obraId = maquina.sessao?.obraId ?? null;
  const recarregarObra = useCallback(async () => {
    if (!userId || !obraId) {
      setObra(undefined);
      return;
    }
    const repo = await obterRepositorio();
    setObra(await repo.porId(userId, obraId));
  }, [userId, obraId]);

  useEffect(() => {
    void recarregarObra().catch((erro) => registrar.erro("não foi possível ler a obra", erro));
  }, [recarregarObra]);

  // ---------- tela acesa só no modo escolhido ----------
  // Só com a preferência ligada, a tela em foco e a sessão LENDO: pausada ou
  // em intervalo, a tela pode apagar como sempre.
  const manterAcesa = emFoco && preferencias.telaAcesa && maquina.sessao?.estado === "lendo";
  useEffect(() => {
    if (manterAcesa) void activateKeepAwakeAsync(TAG_DA_TELA_ACESA);
    else void deactivateKeepAwake(TAG_DA_TELA_ACESA);
    return () => {
      void deactivateKeepAwake(TAG_DA_TELA_ACESA);
    };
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
