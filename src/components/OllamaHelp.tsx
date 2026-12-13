import { OLLAMA_ORIGIN } from '../lib/ollama-connection';

const localLab = 'http://127.0.0.1:4174/?ollama=1#medicina';

export function OllamaHelp({ show }: { show: boolean }) {
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  const pages = location.origin === 'https://rogerin.github.io';
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return <details className="setup-help ollama-help" open={show || mobile}>
    <summary>Como conectar ao Ollama</summary>
    {mobile && <p>O endereço 127.0.0.1 aponta para este aparelho. Para usar o Ollama do Mac, abra o laboratório no próprio Mac. Para rodar aqui, selecione E4B e LiteRT-LM se houver WebGPU.</p>}
    <p><a className="model-source" href={OLLAMA_ORIGIN + '/api/tags'} target="_blank" rel="noreferrer">Abrir API local ↗</a> no mesmo navegador. Se a página não abrir, inicie o aplicativo Ollama ou execute <b>ollama serve</b> no Terminal.</p>
    <p>Se aparecer uma lista em JSON, o serviço está ativo. Confira se este site pode acessar a rede local nas permissões do navegador e clique novamente em <b>Testar conexão com o Ollama</b>.</p>
    {!local && <>
      <h3>Usar o laboratório no Mac</h3>
      <p>Para manter o acesso restrito ao computador, <a className="model-source" href="./KeyCore-IA-Lab.zip" download>baixe o laboratório em ZIP</a> e descompacte em Downloads. No Terminal, com Python 3, execute</p>
      <code>cd "$HOME/Downloads/KeyCore-IA-Lab" &amp;&amp; python3 -m http.server 4174 --bind 127.0.0.1</code>
      <p>Com o Terminal aberto, <a className="model-source" href={localLab} target="_blank" rel="noreferrer">inicie a versão local ↗</a>. Para encerrar, use Ctrl+C no Terminal.</p>
    </>}
    {pages && <details>
      <summary>Continuar no GitHub Pages pelo Mac</summary>
      <p>Se confiar nos sites de rogerin.github.io, autorize essa origem para uma sessão. Encerre o Ollama pela barra de menus antes de executar o comando.</p>
      <code>OLLAMA_ORIGINS="https://rogerin.github.io" ollama serve</code>
      <p>A permissão vale para toda a origem enquanto esse processo estiver ativo. Recarregue a página. Para voltar à configuração habitual, pressione Ctrl+C e reabra o aplicativo.</p>
    </details>}
  </details>;
}
