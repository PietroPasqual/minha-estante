import { useRef, useState } from "react";
import { useStore } from "../../store/useStore";
import { guardaDeConta } from "../../lib/conta";
import * as perfilService from "../../services/perfilService";
import Modal from "../../components/Modal";
import { IconChevronBaixo, IconChevronCima } from "../../components/Icons";
import { definirOrdem, modulosParaEditar } from "./modulos";
// ---------- a folha vem com o modal, e não com quem o abre ----------
// Ele é desenhado a partir do `App.jsx`, fora da árvore do Perfil. Hoje
// só dá para abri-lo DE dentro do Perfil, então o `perfil.css` já estaria
// carregado — mas essa é exatamente a aposta que a moldura da Etapa 2
// perdeu: a regra morava numa folha adiada, e bastou um segundo lugar
// desenhar o componente para ela sumir. O Vite entrega a folha uma vez
// só; pedir aqui não custa nada e tira a aposta.
import "./perfil.css";

// ---------- Arrumar o perfil (Etapa 8) ----------
// Subir, descer e mostrar. É só isso, e o "só" é decisão.
//
// ---------- por que NÃO arrastar ----------
// Arrastar é bonito e é o gesto que todo mundo espera, mas ele é o único
// dos três que não funciona sem ponteiro, sem visão e sem uma mão firme.
// A especificação chamou o arraste de "opcional e só como atalho", e
// atalho é exatamente o que ele seria: uma segunda forma de fazer o que
// os botões já fazem, com o triplo do código e um caminho de teclado
// para manter em pé de qualquer jeito.
//
// Então os botões vieram primeiro, inteiros. O arraste cabe depois, por
// cima, sem tirar nada.
//
// ---------- as duas famílias são editadas separadas ----------
// O perfil tem duas zonas ("quem você é" e "o acervo") e um módulo não
// atravessa a fronteira — misturar "Lendo agora" com as estatísticas
// desfaria a única hierarquia que a tela tem. Duas listas, então, e o
// `definirOrdem` costura as duas na mesma coluna do banco.

const FAMILIAS = [
  { id: "identidade", nome: "Você", dica: "Quem você é e o que está acontecendo agora" },
  { id: "acervo", nome: "Acervo", dica: "O que você já leu e assistiu" },
];

// Os blocos que têm controle próprio em Configurações › Aparência, e o
// campo em que o atalho "configurar" pousa.
const CAMPO_DO_MODULO = {
  destaques: "g-destaques",
  titulo: "g-titulo",
  "lendo-agora": "g-lendo-agora",
  "obra-da-vez": "g-obra-da-vez",
  maratona: "g-maratona",
  "lista-destaque": "g-lista-destaque",
};

/**
 * Move um item de `de` para `para`, devolvendo um array novo.
 *
 * @param {string[]} lista
 * @param {number} de
 * @param {number} para
 */
function mover(lista, de, para) {
  if (para < 0 || para >= lista.length) return lista;
  const nova = [...lista];
  const [item] = nova.splice(de, 1);
  nova.splice(para, 0, item);
  return nova;
}

export default function OrdemModulosModal() {
  const user = useStore((s) => s.user);
  const perfil = useStore((s) => s.perfil);
  const setPerfil = useStore((s) => s.setPerfil);
  const fechar = useStore((s) => s.fecharOrdemModulos);
  const mostrarToast = useStore((s) => s.mostrarToast);

  // ---------- o estado é local até o "Salvar" ----------
  // Ao contrário dos interruptores da Privacidade, que gravam na hora:
  // aqui cada toque é um passo de um arranjo, e gravar a cada passo
  // faria dez idas ao banco para mover um bloco três posições. O que a
  // pessoa decide é o resultado, não cada passo.
  const [inicial] = useState(() => ({
    identidade: modulosParaEditar(perfil && perfil.ordem_modulos, "identidade"),
    acervo: modulosParaEditar(perfil && perfil.ordem_modulos, "acervo"),
  }));
  const [linhas, setLinhas] = useState(inicial);
  const abrirConfigEm = useStore((s) => s.abrirConfigEm);
  // O atalho "configurar" fecha o modal; com o arranjo mexido e não
  // salvo, fechar perderia o trabalho — então ele só aparece intocado.
  const intocado = linhas === inicial;
  const [salvando, setSalvando] = useState(false);

  // ---------- o anúncio para quem não vê a lista se mexer ----------
  // Sem ele, apertar "Subir" não produz retorno nenhum num leitor de
  // tela: o foco continua no mesmo botão, e o botão diz a mesma coisa.
  // A frase diz o que mudou E onde parou, porque "subiu" sozinho não
  // responde "subiu para onde".
  const [aviso, setAviso] = useState("");

  // O foco tem de seguir o item, e não ficar no lugar: apertar "Subir"
  // três vezes seguidas é o gesto normal, e com o foco parado o terceiro
  // toque moveria outro bloco.
  const botoes = useRef(/** @type {Record<string, HTMLButtonElement|null>} */ ({}));

  const mexer = (familia, indice, passo) => {
    const atual = linhas[familia];
    const destino = indice + passo;
    if (destino < 0 || destino >= atual.length) return;
    const nova = mover(atual, indice, destino);
    setLinhas({ ...linhas, [familia]: nova });
    setAviso(`${atual[indice].rotulo}: posição ${destino + 1} de ${nova.length}`);
    // O nó do botão muda de lugar no DOM; devolver o foco depois do
    // desenho é o que faz o terceiro toque acertar o mesmo bloco.
    const chave = `${familia}:${atual[indice].id}:${passo > 0 ? "baixo" : "cima"}`;
    requestAnimationFrame(() => botoes.current[chave]?.focus());
  };

  const alternar = (familia, indice) => {
    const atual = linhas[familia];
    const linha = atual[indice];
    if (!linha.podeEsconder) return;
    const nova = atual.map((l, i) => (i === indice ? { ...l, visivel: !l.visivel } : l));
    setLinhas({ ...linhas, [familia]: nova });
    setAviso(`${linha.rotulo}: ${linha.visivel ? "escondido" : "aparecendo"}`);
  };

  const salvar = async () => {
    const minha = guardaDeConta(useStore.getState);
    setSalvando(true);
    // Uma família de cada vez, encadeadas: `definirOrdem` preserva o que
    // não é da família que recebe, então a segunda chamada tem de ver o
    // resultado da primeira. Em paralelo, uma apagaria a outra.
    let ordem = perfil && perfil.ordem_modulos;
    for (const { id } of FAMILIAS) {
      ordem = definirOrdem(
        ordem,
        linhas[id].filter((l) => l.visivel).map((l) => l.id),
        linhas[id].filter((l) => !l.visivel).map((l) => l.id),
        /** @type {"identidade"|"acervo"} */ (id)
      );
    }
    // A tela vira antes da rede, como o resto do perfil.
    setPerfil({ ...(perfil || { user_id: user.id }), ordem_modulos: ordem });
    try {
      const salvo = await perfilService.salvarPerfil(user.id, { ordem_modulos: ordem });
      if (!minha()) return;
      setPerfil(salvo);
      fechar();
    } catch (e) {
      if (!minha()) return;
      setPerfil({ ...(perfil || { user_id: user.id }), ordem_modulos: perfil?.ordem_modulos });
      mostrarToast("Não deu para salvar a ordem agora.");
      setSalvando(false);
    }
  };

  // "Como era antes" e não "tudo visível": o padrão é a ausência de
  // opinião, e é o que a coluna nula quer dizer.
  const restaurar = () => {
    setLinhas({
      identidade: modulosParaEditar(null, "identidade"),
      acervo: modulosParaEditar(null, "acervo"),
    });
    setAviso("Ordem e visibilidade voltaram ao padrão");
  };

  // Os que vão APARECER, e não o total fixo: com seis escondidos, um
  // "Salvar (14 blocos)" dizia que esconder não tinha funcionado.
  const visiveis = FAMILIAS.reduce(
    (n, fam) => n + linhas[fam.id].filter((l) => l.visivel).length,
    0
  );

  return (
    <Modal onClose={fechar} rotulo="Arrumar o perfil" className="ordem-modal">
      <h2 className="display">Arrumar o perfil</h2>
      <p className="sub">
        A ordem e o que aparece valem também para quem visita seu perfil. Recolher um bloco continua
        sendo só neste aparelho.
      </p>

      {/* ---------- o anúncio é UM, e fica fora das listas ----------
          Um `aria-live` por linha faria o leitor de tela anunciar a
          região inteira a cada movimento, porque a lista reordena. Uma
          região só, vazia no desenho inicial, diz exatamente a frase. */}
      <p className="sr-only" role="status" aria-live="polite">
        {aviso}
      </p>

      {FAMILIAS.map((fam) => (
        <div className="ordem-familia" key={fam.id}>
          <h3 className="rotulo-grupo" id={`ordem-${fam.id}`}>
            {fam.nome} <span className="label-hint">{fam.dica}</span>
          </h3>
          <ul className="ordem-lista" aria-labelledby={`ordem-${fam.id}`}>
            {linhas[fam.id].map((linha, i) => (
              <li key={linha.id} className={`ordem-item ${linha.visivel ? "" : "escondido"}`}>
                <span className="ordem-nome">
                  {/* A posição escrita, e não só implícita pela pilha:
                      ela é o que o anúncio diz, e ver o mesmo número na
                      tela é o que liga uma coisa à outra. */}
                  <span className="ordem-num mono" aria-hidden="true">
                    {i + 1}
                  </span>
                  {linha.rotulo}
                </span>
                <span className="ordem-acoes">
                  {intocado && CAMPO_DO_MODULO[linha.id] && (
                    <button
                      type="button"
                      className="link-btn ordem-configurar"
                      aria-label={`Configurar ${linha.rotulo}`}
                      onClick={() => {
                        fechar();
                        abrirConfigEm("aparencia", CAMPO_DO_MODULO[linha.id]);
                      }}
                    >
                      configurar
                    </button>
                  )}
                  {/* A classe `on` E o `aria-pressed`: o primeiro é o que
                      se vê, o segundo é o que se ouve. Só o segundo
                      deixava os catorze chips idênticos na tela. */}
                  <button
                    type="button"
                    className={`chip ${linha.visivel ? "on" : ""}`}
                    aria-pressed={linha.visivel}
                    disabled={!linha.podeEsconder}
                    onClick={() => alternar(fam.id, i)}
                  >
                    Mostrar
                  </button>
                  {/* `aria-label` com o NOME do bloco: dez botões "Subir"
                      iguais numa lista não dizem qual é qual quando se
                      navega por eles direto. */}
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Subir ${linha.rotulo}`}
                    disabled={i === 0}
                    ref={(el) => (botoes.current[`${fam.id}:${linha.id}:cima`] = el)}
                    onClick={() => mexer(fam.id, i, -1)}
                  >
                    <IconChevronCima aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Descer ${linha.rotulo}`}
                    disabled={i === linhas[fam.id].length - 1}
                    ref={(el) => (botoes.current[`${fam.id}:${linha.id}:baixo`] = el)}
                    onClick={() => mexer(fam.id, i, 1)}
                  >
                    <IconChevronBaixo aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ))}

      <div className="modal-actions">
        <button type="button" className="btn-ghost" onClick={restaurar}>
          Voltar ao padrão
        </button>
        <button type="button" className="btn-fetch" onClick={salvar} disabled={salvando}>
          {salvando
            ? "Salvando…"
            : `Salvar (${visiveis} ${visiveis === 1 ? "visível" : "visíveis"})`}
        </button>
      </div>
    </Modal>
  );
}
