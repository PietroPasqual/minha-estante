import { useStore } from "../../store/useStore";
import { copiarTexto } from "../../lib/navegador";
import { PIX, APOIO_URL, linkValido, temApoio } from "../../lib/apoio";

// ---------- Apoiar o Estanty ----------
// O app é de graça, não tem anúncio e não vende dado. O que ele custa é
// o domínio e a hospedagem — uma conta pequena, e de uma pessoa só.
//
// ---------- por que fica por último, e discreto ----------
// Pedir dinheiro no meio da tela é o começo do caminho que leva ao
// banner que ninguém quer. Este cartão fica DEPOIS de tudo que a pessoa
// veio ver, não interrompe nada, e não aparece duas vezes. Quem nunca
// rolar até aqui nunca vai saber que ele existe — e está certo assim.
//
// Sem configuração ele não existe: ver lib/apoio.js.
export default function ApoioCard() {
  const mostrarToast = useStore((s) => s.mostrarToast);

  if (!temApoio()) return null;

  const copiar = async () => {
    const ok = await copiarTexto(PIX);
    mostrarToast(ok ? "Chave Pix copiada!" : "Não consegui copiar — selecione a chave acima.");
  };

  return (
    <section className="perfil-card apoio-card">
      {/* Texto puro, como todos os outros cartões do Perfil: nenhum
          deles põe ícone no rótulo. O SVG que estava aqui saía do
          tamanho de um cartão inteiro, porque o `.perfil-handle` nunca
          precisou dimensionar imagem. */}
      <span className="perfil-handle alt">Apoiar</span>
      <p className="apoio-texto">
        O Estanty é de graça, não tem anúncio e não vende os seus dados. Se ele te serve, ajudar com
        o domínio e a hospedagem faz diferença.
      </p>

      {PIX && (
        <div className="apoio-pix">
          {/* `readOnly` e não `disabled`: campo desabilitado não deixa
              selecionar o texto, e selecionar à mão é o plano B de quem
              está num navegador que barra a área de transferência. */}
          <input className="apoio-chave mono" value={PIX} readOnly aria-label="Chave Pix" />
          <button type="button" className="btn-ghost apoio-copiar" onClick={copiar}>
            Copiar
          </button>
        </div>
      )}

      {linkValido(APOIO_URL) && (
        // `noopener` porque sem ele a página aberta ganha acesso à
        // `window.opener` e pode trocar o endereço desta aba por trás.
        <a
          className="btn-ghost apoio-link"
          href={APOIO_URL}
          target="_blank"
          rel="noopener noreferrer"
        >
          Apoiar por outro meio
        </a>
      )}
    </section>
  );
}
