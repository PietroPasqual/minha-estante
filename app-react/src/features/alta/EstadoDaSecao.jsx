import { estaOffline } from "../../lib/fila";

// ---------- A linha que fala quando a lista não fala ----------
// A descoberta tem quatro listas — a semana, as populares, os resultados
// da busca e, com filtro, o recorte deles —, e cada uma pode estar
// carregando ou ter falhado. Escritas uma a uma, essas frases já
// nasceriam diferentes entre si: "carregando…", "procurando…", "não foi
// possível", "falha ao buscar".
//
// Aqui elas são uma só peça, e a diferença entre as listas cabe numa
// palavra (`oQue`).
//
// ---------- e por que a falta de conexão tem texto PRÓPRIO ----------
// "Não foi possível carregar" com o celular no modo avião é verdade e não
// serve: manda tentar de novo quem não tem como. Offline, o que a pessoa
// precisa saber é que o problema não é o app nem a obra — e é a única
// falha desta tela em que "Tentar novamente" não é o próximo passo.
//
// A leitura é feita na HORA de desenhar, e não guardada: entre a falha e
// o desenho a conexão pode ter voltado, e é o estado de agora que importa.
export default function EstadoDaSecao({ carregando, erro, aoTentar, oQue = "a lista" }) {
  if (carregando) {
    return (
      <p className="alta-estado label-hint" role="status">
        carregando {oQue}…
      </p>
    );
  }
  if (!erro) return null;

  if (estaOffline()) {
    return (
      <p className="alta-estado label-hint" role="status">
        Sem conexão — {oQue} volta quando a internet voltar.
      </p>
    );
  }

  return (
    <p className="alta-estado label-hint" role="status">
      Não foi possível carregar {oQue}.{" "}
      {aoTentar && (
        <button type="button" className="alta-tentar" onClick={aoTentar}>
          Tentar novamente
        </button>
      )}
    </p>
  );
}
