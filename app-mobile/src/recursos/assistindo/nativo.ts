import { NativeModule, requireOptionalNativeModule } from "expo";
import { Platform } from "react-native";

import { PACOTES, type SessaoBruta } from "@/nucleo/assistindo";

export type EpisodioVistoBruto = {
  sessao: SessaoBruta;
  assistidoMs: number;
  contadoEm: number;
};

// ---------- a porta do módulo nativo de sessões de mídia (ADR 0076) ----------
// Só existe no Android (no iOS nenhuma API pública lê o que outro app está
// tocando). Opcional de propósito: num build sem o módulo, nos testes e no
// iOS, a porta diz "indisponível" em vez de derrubar o app.
declare class ModuloSessoesDeMidia extends NativeModule<{ aoMudar: () => void }> {
  temAcesso(): boolean;
  abrirAjustesDeAcesso(): void;
  ler(pacotes: string[]): SessaoBruta[];
  observar(pacotes: string[]): void;
  pararDeObservar(): void;
  segundoPlanoAtivo?(): boolean;
  configurarSegundoPlano?(ativado: boolean, pacotes: string[]): void;
  drenarVistosEmSegundoPlano?(): EpisodioVistoBruto[];
}

const modulo =
  Platform.OS === "android"
    ? requireOptionalNativeModule<ModuloSessoesDeMidia>("SessoesDeMidia")
    : null;

export const disponivel = modulo !== null;

export function temAcesso(): boolean {
  return modulo?.temAcesso() ?? false;
}

export function abrirAjustesDeAcesso(): void {
  modulo?.abrirAjustesDeAcesso();
}

// Sempre e só os pacotes dos streamings: o nativo descarta o resto antes de
// chegar aqui, e a lista sai do núcleo para não existir uma segunda.
export function lerSessoes(): SessaoBruta[] {
  return modulo?.ler([...PACOTES]) ?? [];
}

// Chama aoMudar quando uma sessão dos streamings muda; devolve quem desliga.
export function observarSessoes(aoMudar: () => void): () => void {
  if (!modulo) return () => {};
  const assinatura = modulo.addListener("aoMudar", aoMudar);
  modulo.observar([...PACOTES]);
  return () => {
    assinatura.remove();
    modulo.pararDeObservar();
  };
}

export function segundoPlanoAtivo(): boolean {
  return modulo?.segundoPlanoAtivo?.() ?? false;
}

export function configurarSegundoPlano(ativado: boolean): void {
  modulo?.configurarSegundoPlano?.(ativado, [...PACOTES]);
}

export function drenarVistosEmSegundoPlano(): EpisodioVistoBruto[] {
  return modulo?.drenarVistosEmSegundoPlano?.() ?? [];
}
