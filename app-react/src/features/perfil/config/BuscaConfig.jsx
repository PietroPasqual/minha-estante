import { IconBusca } from "../../../components/Icons";

// ---------- A busca no topo do índice ----------
// Configurações são a tela que a pessoa abre já sabendo o que procura
// ("onde troco a senha?"), e seis categorias com descrição ainda pedem
// que ela leia seis linhas. A busca é o atalho: digitar "senha" mostra
// a linha que leva direto ao campo.
//
// O campo é controlado por quem o desenha (`IndiceConfig`), que é quem
// tem a lista para filtrar. Esta peça só sabe desenhar o campo — e o
// rótulo, que fica fora da tela: o ícone de lupa diz o que é para quem
// vê, e o `label` diz para quem ouve.
//
// O desenho é o da busca da estante (`.busca-camada-campo`): moldura de
// tinta, sombra dura, lupa dentro. A primeira versão usava a caixa cinza
// dos campos de formulário, e ela lia como um campo a preencher, não
// como uma busca — no app, buscar sempre teve moldura.
export default function BuscaConfig({ valor, onChange }) {
  return (
    <div className="config-busca">
      <label htmlFor="config-busca" className="sr-only">
        Buscar configuração
      </label>
      <IconBusca aria-hidden="true" />
      <input
        id="config-busca"
        className="config-busca-input"
        type="search"
        autoComplete="off"
        placeholder="Buscar configuração"
        value={valor}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
