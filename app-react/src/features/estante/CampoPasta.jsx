import { useEffect, useRef, useState } from "react";
import { useCampos } from "../../store/useCampos";
import { useStore } from "../../store/useStore";
import { guardaDeConta } from "../../lib/conta";
import { nomesDasPastas } from "../../lib/pastas";
import { IconPasta } from "../../components/Icons";
import "./campo-pasta.css";

// ---------- o campo Pasta do formulário da obra ----------
// Escolher continua sendo um `<select>` com as pastas que existem: digitar
// o nome no próprio campo criava pasta por engano a cada erro de
// digitação, e foi isso que separou a criação do cadastro.
//
// O que faltava era o caminho. Criar uma pasta exigia fechar o
// formulário, achar "Pastas" no menu da estante e voltar. O "+ Nova
// pasta" abre a criação aqui mesmo — o mesmo `criarPasta` da tela de
// Pastas, com as mesmas regras — e a pasta criada já fica escolhida.
//
// ---------- nada aqui é `disabled` enquanto a pasta é criada ----------
// Desabilitar o controle que tem o foco joga o foco no `body` (medido no
// Chromium), e ele não volta quando o controle reabilita. Daí o Escape
// seguinte chegava ao listener do Modal e fechava o formulário inteiro.
// O campo fica `readOnly`, os botões ficam `aria-disabled`, e quem
// segura o clique repetido é o `if (salvando)` de cada ação.

// Enter e Escape de quem está montando a palavra num IME (japonês,
// chinês, coreano) são do IME: confirmam ou desfazem o candidato. É a
// mesma guarda da conversa (Conversa.jsx); o 229 cobre o Safari.
const compondo = (e) => e.nativeEvent?.isComposing || e.keyCode === 229;

export default function CampoPasta({ pasta, setPasta, pastas, aoCriarPasta }) {
  const { criarPasta, mostrarToast } = useCampos("criarPasta", "mostrarToast");
  const [criando, setCriando] = useState(false);
  const [nome, setNome] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const botaoNova = useRef(null);
  const campoNome = useRef(null);
  const escolha = useRef(null);
  // Para onde o foco volta quando a criação fecha: o `+ Nova pasta` ao
  // cancelar, o `<select>` com a pasta nova ao criar.
  const focoAoFechar = useRef(null);

  // O formulário segura o "Salvar" enquanto a pasta é criada: salvar
  // antes gravaria a obra na pasta anterior.
  useEffect(() => {
    aoCriarPasta?.(salvando);
  }, [salvando, aoCriarPasta]);

  useEffect(() => {
    if (criando) campoNome.current?.focus();
    else if (focoAoFechar.current) {
      focoAoFechar.current.focus();
      focoAoFechar.current = null;
    }
  }, [criando]);

  const fechar = (destino) => {
    if (salvando) return;
    focoAoFechar.current = destino;
    setCriando(false);
    setNome("");
    setErro("");
  };

  const criar = async () => {
    if (salvando) return;
    const limpo = nome.trim();
    if (!limpo) {
      setErro("Dê um nome para a pasta.");
      campoNome.current?.focus();
      return;
    }
    // Já existe: escolher é o que a pessoa queria, e não um erro.
    if (pastas.includes(limpo)) {
      setPasta(limpo);
      fechar(escolha.current);
      return;
    }
    setErro("");
    setSalvando(true);
    const minha = guardaDeConta(useStore.getState);
    const resultado = await criarPasta(limpo);
    if (!minha()) return;
    setSalvando(false);
    if (resultado.erro) {
      // A lista que este formulário viu pode estar velha: o `criarPasta`
      // recarrega as pastas antes de conferir, e a pasta pode ter vindo
      // de outro aparelho. Se ela existe agora, é só escolher.
      const { obras, colecoes } = useStore.getState();
      if (nomesDasPastas(obras, colecoes).includes(limpo)) {
        setPasta(limpo);
        focoAoFechar.current = escolha.current;
        setCriando(false);
        setNome("");
        setErro("");
        return;
      }
      setErro(resultado.erro);
      campoNome.current?.focus();
      return;
    }
    setPasta(resultado.nome);
    focoAoFechar.current = escolha.current;
    setCriando(false);
    setNome("");
    mostrarToast("Pasta criada.");
  };

  // O Escape fecha só a caixinha, venha de onde vier dentro dela: sem
  // parar a propagação, ele chegaria ao listener do Modal e fecharia o
  // formulário inteiro. Durante a gravação ele é engolido, sem fechar.
  const teclaEscape = (e) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    if (compondo(e)) return;
    e.preventDefault();
    fechar(botaoNova.current);
  };

  return (
    <div className="field campo-largo campo-pasta">
      <label htmlFor="f-serie">Pasta</label>
      <div className="campo-pasta-linha">
        <select id="f-serie" ref={escolha} value={pasta} onChange={(e) => setPasta(e.target.value)}>
          <option value="">Sem pasta</option>
          {pasta && !pastas.includes(pasta) && (
            <option value={pasta} disabled>
              {pasta} (pasta indisponível)
            </option>
          )}
          {pastas.map((nomePasta) => (
            <option value={nomePasta} key={nomePasta}>
              {nomePasta}
            </option>
          ))}
        </select>
        {/* Sempre montado: é para ele que o foco volta ao cancelar. */}
        <button
          type="button"
          className="btn-fetch"
          ref={botaoNova}
          onClick={() => (criando ? fechar(botaoNova.current) : setCriando(true))}
          onKeyDown={criando ? teclaEscape : undefined}
          aria-expanded={criando}
          aria-controls={criando ? "f-pasta-nova-caixa" : undefined}
          aria-disabled={salvando || undefined}
        >
          <IconPasta aria-hidden="true" /> Nova pasta
        </button>
      </div>

      {criando && (
        <div className="campo-pasta-nova" id="f-pasta-nova-caixa">
          <label htmlFor="f-pasta-nova">Nome da nova pasta</label>
          <div className="campo-pasta-linha">
            <input
              id="f-pasta-nova"
              ref={campoNome}
              value={nome}
              maxLength={120}
              autoComplete="off"
              readOnly={salvando}
              aria-invalid={!!erro}
              aria-describedby={erro ? "f-pasta-nova-erro" : undefined}
              onChange={(e) => {
                setNome(e.target.value);
                setErro("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !compondo(e)) {
                  e.preventDefault();
                  criar();
                } else teclaEscape(e);
              }}
            />
            <button
              type="button"
              className="btn-fetch campo-pasta-criar"
              onClick={criar}
              onKeyDown={teclaEscape}
              aria-disabled={salvando || undefined}
            >
              {salvando ? "Criando…" : "Criar"}
            </button>
            <button
              type="button"
              className="btn-fetch"
              onClick={() => fechar(botaoNova.current)}
              onKeyDown={teclaEscape}
              aria-disabled={salvando || undefined}
            >
              Cancelar
            </button>
          </div>
          {erro && (
            <p id="f-pasta-nova-erro" className="field-error" role="alert">
              {erro}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
