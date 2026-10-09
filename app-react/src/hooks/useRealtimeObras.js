import { useEffect } from "react";
import { sb } from "../lib/supabase";
import { useStore } from "../store/useStore";
import { filaAplicar } from "../lib/fila";
import { guardaDeConta } from "../lib/conta";
import { inserirObra } from "../lib/obras";
import { capDoEventoVale } from "../lib/capitulo-em-voo";

// ---------- Sincronização entre dispositivos ----------
// Se você marca um capítulo no celular, o PC atualiza sozinho.
export function useRealtimeObras() {
  // Seletores em vez de `useStore()`: estes hooks moram no App, então
  // assinar o estado inteiro fazia QUALQUER mudança (um toast, marcar um
  // capítulo) redesenhar a árvore toda. `obras` nem era usado aqui — o
  // efeito lê a lista atual com getState() na hora do evento.
  const user = useStore((s) => s.user);
  const setObras = useStore((s) => s.setObras);

  useEffect(() => {
    if (!user) return;

    const minha = guardaDeConta(useStore.getState);
    const aplicar = (obras) => setObras(filaAplicar(obras, user.id));
    const canal = sb
      .channel("obras-" + user.id)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "obras", filter: `user_id=eq.${user.id}` },
        (payload) => {
          if (!minha()) return;
          const atuais = useStore.getState().obras;
          if (payload.eventType === "INSERT") {
            // a mesma porta que o `salvarObra` usa: os dois inserem a
            // MESMA obra quando o aviso e a resposta se cruzam, e o
            // guarda por `find` aqui não bastava — ele só via a lista
            // deste instante. Ver lib/obras.js.
            aplicar(inserirObra(atuais, payload.new));
          } else if (payload.eventType === "UPDATE") {
            // ---------- funde, e não substitui ----------
            // `payload.new` é a linha da tabela `obras`, e a anotação
            // não mora mais lá: ela foi para `obras_notas` quando a
            // coluna `notes` saiu por vazamento de RLS. O evento chega
            // SEM o campo, e trocar o objeto inteiro apagava a anotação
            // da memória.
            //
            // E não parava na tela: o `ObraForm` abre com
            // `edit?.notes || ""`, então o campo aparecia vazio; salvar
            // mandava `notes: null`, e `salvarNota` apaga a linha quando
            // o texto vem vazio. Uma anotação que ninguém tocou sumia do
            // BANCO, e bastava marcar um capítulo para o evento chegar.
            //
            // Espalhar preserva o que a linha de `obras` não tem e a
            // memória tem; tudo que É coluna de lá continua vindo do
            // evento, inclusive quando o valor virou nulo.
            //
            // ---------- menos o capítulo que ainda está em voo ----------
            // Este aviso volta para o aparelho que o CAUSOU, e volta
            // atrasado: com o dedo clicando no +, ele chega com o número
            // de duas gravações atrás e empurrava a tela de volta para
            // lá — "fica indo e vindo, e às vezes para alguns capítulos
            // antes". Ver lib/capitulo-em-voo.js: enquanto há capítulo
            // em voo daqui, o `chapter` do aviso é descartado e o resto
            // da linha continua entrando.
            const vindo = { ...payload.new };
            if (!capDoEventoVale(vindo.id, vindo.chapter)) delete vindo.chapter;
            aplicar(atuais.map((o) => (o.id === vindo.id ? { ...o, ...vindo } : o)));
          } else if (payload.eventType === "DELETE") {
            aplicar(atuais.filter((o) => o.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => sb.removeChannel(canal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
}
