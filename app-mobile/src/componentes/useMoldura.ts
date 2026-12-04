import { useEffect, useState } from "react";

import { useMovimentoReduzido } from "@/design/acessibilidade";
import { useTema } from "@/design/tema";
import { lerArte } from "@/recursos/molduras/arquivos";
import {
  VIVAS_EM_CANVAS,
  chaveDaArte,
  htmlDaMoldura,
  variaveisDaMoldura,
} from "@/recursos/molduras/desenho";
import { ARTES, FOGO_VIVO, PARADAS } from "@/recursos/molduras/pacote";
import { registrar } from "@/seguranca/logger";

export type PropsDaMoldura = {
  id: string | null | undefined;
  // a foto em pontos; a moldura ocupa 150% dela, centrada
  tamanho: number;
  animar?: boolean;
  corDaMoldura?: string | null;
  corDestaque?: string | null;
};

// O HTML pronto da moldura, ou `null` enquanto a arte é lida (ou se não
// deu para ler: aí o avatar fica sem moldura, e nada mais muda).
export function useHtmlDaMoldura({
  id,
  animar = false,
  corDaMoldura = null,
  corDestaque = null,
}: PropsDaMoldura): string | null {
  const { nome, cor } = useTema();
  const reduzido = useMovimentoReduzido();
  // O HTML guarda para QUAL pedido foi montado: trocada a moldura, a cor
  // ou o tema, o antigo deixa de valer na hora, sem esperar a leitura nova.
  const [pronto, setPronto] = useState<{ para: string; html: string } | null>(null);
  const chave = chaveDaArte(id);
  // Quem pediu menos movimento no aparelho vê a moldura parada, como no site.
  const vivo = animar && !reduzido;

  const pedido = [chave, vivo, nome, corDaMoldura, corDestaque, cor.ink].join("|");

  useEffect(() => {
    if (!chave || !id) return undefined;
    let viva = true;
    const comFogo = vivo && VIVAS_EM_CANVAS.has(id);
    // Parada, o desenho parado do site quando ele tem um (Passo 16p); sem
    // ele, a viva com o relógio no zero, que é igual.
    const modulo = (!vivo && PARADAS[chave]) || ARTES[chave];
    void Promise.all([lerArte(modulo), comFogo ? lerArte(FOGO_VIVO) : null])
      .then(([arte, fogo]) => {
        if (!viva || !arte) return;
        setPronto({
          para: pedido,
          html: htmlDaMoldura({
            arte,
            fogo,
            id,
            animar: vivo,
            variaveis: variaveisDaMoldura({ tema: nome, cores: cor, corDaMoldura, corDestaque }),
          }),
        });
      })
      .catch((erro: unknown) => registrar.aviso("não deu para montar a moldura", erro));
    return () => {
      viva = false;
    };
  }, [pedido, chave, id, vivo, nome, cor, corDaMoldura, corDestaque]);

  return chave && pronto?.para === pedido ? pronto.html : null;
}
