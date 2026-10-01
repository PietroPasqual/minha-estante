import { Pressable } from "react-native";

import { IconeEstrela } from "@/componentes/Icones";

// ---------- favoritar a um toque, do card e do detalhe ----------
// A coluna existia, a estrela era desenhada e não havia como marcar: 19
// das 43 contas de produção usam favoritos (medido em 01/10, ADR 0027). O
// rótulo diz a AÇÃO e a obra — numa lista, "Favoritar" sozinho não diz de
// qual — e o estado vai em `selected`, que o leitor de tela anuncia.
export function BotaoFavorito({
  nome,
  favorita,
  aoAlternar,
  tamanho = 22,
}: {
  nome: string;
  favorita: boolean;
  aoAlternar: () => void;
  tamanho?: number;
}) {
  return (
    <Pressable
      onPress={aoAlternar}
      accessibilityRole="button"
      accessibilityState={{ selected: favorita }}
      accessibilityLabel={favorita ? `Remover ${nome} dos favoritos` : `Favoritar ${nome}`}
      hitSlop={6}
      style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
    >
      <IconeEstrela tamanho={tamanho} cheia={favorita} />
    </Pressable>
  );
}
