import Capa from "../../components/Capa";
import Modulo from "./Modulo";
import { IconeTipo } from "../../components/Icons";
import { progressoDe, tipoDe } from "../../lib/helpers";
import { obraEmLeitura, posicaoEmTexto } from "../../lib/lendoAgora";
import { estaOculto } from "./modulos";

// ---------- "Lendo agora" ----------
// O que a pessoa está no meio, em destaque: capa grande, nome, tipo, o
// ponto em que parou e a barra de progresso.
//
// ---------- um componente para o dono e para quem visita ----------
// Mesmo par do `DestaquesCard`: com `aoAbrir` a linha é um botão que
// leva ao formulário da obra; sem ele é um `div`, e não um botão
// desligado — botão que não faz nada ainda entra na navegação por
// teclado e promete o que não cumpre.
//
// ---------- some quando não há o que mostrar ----------
// E não vira "escolha o que você está lendo" na tela de ninguém. Quem
// não tem nada em leitura tem o perfil exatamente como era antes deste
// recurso — a mesma regra do `DestaquesCard`, e o motivo é o mesmo: um
// módulo que só diz "vazio" é um módulo que gasta a atenção de quem
// veio ver outra coisa.
//
// Quem quiser escolher a obra à mão (ou desligar o bloco) faz isso em
// Configurações › Aparência, e é de lá que vem `escolhida`.
export default function LendoAgoraCard({
  obras,
  leituras,
  escolhida,
  ordem,
  aoAbrir,
  acao = null,
}) {
  // A visibilidade é conferida ANTES de procurar a obra: quem desligou o
  // bloco desligou o bloco, e não "o bloco quando ele estiver vazio".
  if (estaOculto(ordem, "lendo-agora")) return null;

  const obra = obraEmLeitura(obras || [], leituras || [], escolhida);
  if (!obra) return null;

  const t = tipoDe(obra);
  const pct = progressoDe(obra);
  const posicao = posicaoEmTexto(obra);
  const Linha = aoAbrir ? "button" : "div";

  return (
    // A alça diz "Agora" e o título diz o verbo do tipo: para um anime
    // sai "Vendo agora", e escrever "Lendo" em cima de um anime seria o
    // mesmo erro que o `statusLabel` já conserta na estante.
    <Modulo acao={acao} id="lendo-agora" alca="Agora" titulo={`${t.verbo} agora`}>
      <Linha
        className={`lendo-obra ${aoAbrir ? "" : "somente-ver"}`}
        {...(aoAbrir
          ? { type: "button", onClick: () => aoAbrir(obra), title: `Editar ${obra.name}` }
          : {})}
      >
        <Capa url={obra.cover_url} nome={obra.name} tipo={obra.tipo} />
        <span className="lendo-txt">
          <span className="lendo-nome">{obra.name}</span>
          <span className="lendo-tipo">
            <IconeTipo tipo={obra.tipo} aria-hidden="true" /> {t.label}
          </span>
          <span className="lendo-pos mono">{posicao}</span>
        </span>
      </Linha>

      {/* A mesma barra do card da estante (`.progress`, no index.css):
          é o mesmo objeto dizendo a mesma coisa, e desenhar uma segunda
          faria o progresso parecer duas medidas diferentes. Ela já se
          pinta com `--acento`, então herda a cor de quem está aberto.

          `aria-valuetext` porque o número sozinho não diz o que mede:
          quem ouve a tela recebe "Capítulo 12 de 48" em vez de "25". */}
      {pct !== null && (
        <div
          className="progress"
          role="progressbar"
          aria-label="Progresso"
          aria-valuenow={Math.round(pct)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={posicao}
        >
          {pct > 0 && (
            <div
              className={`progress-fill ${pct >= 100 ? "done" : ""}`}
              style={{ width: `${pct}%` }}
            />
          )}
        </div>
      )}
    </Modulo>
  );
}
