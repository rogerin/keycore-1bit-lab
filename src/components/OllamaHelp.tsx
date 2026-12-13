import { useState } from 'react';
import { ollamaOrigin, type OllamaPort } from '../lib/ollama-connection';

const localLab = 'http://127.0.0.1:4174/?ollama=1#medicina';
const pages = location.origin === 'https://rogerin.github.io';
const session = 'OLLAMA_HOST=127.0.0.1:11435 OLLAMA_ORIGINS=https://rogerin.github.io OLLAMA_NO_CLOUD=1 ollama serve';

const authorize = [
  'origens="$(launchctl getenv OLLAMA_ORIGINS)"',
  'if [[ ",$origens," != *",https://rogerin.github.io,"* ]]; then',
  '  launchctl setenv OLLAMA_ORIGINS "${origens:+$origens,}https://rogerin.github.io"',
  'fi',
].join('\n');

function Command({ value }: { value: string }) {
  const [label, setLabel] = useState('Copiar comando');
  async function copy() {
    try { await navigator.clipboard.writeText(value); setLabel('Comando copiado'); }
    catch { setLabel('Selecione e copie o comando acima'); }
  }
  return <div className="ollama-command">
    <code dir="ltr">{value}</code>
    <button className="button-quiet" type="button" onClick={copy} aria-live="polite">{label}</button>
  </div>;
}

export function OllamaSession() {
  if (!pages) return <p>Inicie o Ollama na porta 11435 do próprio computador ou selecione a porta padrão 11434.</p>;
  return <div className="setup-help ollama-help">
    <h3>Conectar sem fechar o aplicativo</h3>
    <p>Este comando inicia outra sessão no próprio Mac. Use apenas se confiar em todos os sites de <b>rogerin.github.io</b>. A autorização vale para toda essa origem.</p>
    <Command value={session} />
    <p>Execute no Terminal e deixe a janela aberta. Clique em <b>Testar conexão com o Ollama</b>. Para encerrar a sessão temporária, pressione Ctrl+C no Terminal.</p>
  </div>;
}

type Props = { show: boolean; port: OllamaPort; switchPort: (value: string) => void };

export function OllamaHelp({ show, port, switchPort }: Props) {
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const safari = /Version\/.*Safari\//.test(navigator.userAgent);
  const origin = ollamaOrigin(port);
  const check = `curl -sS --max-time 5 -o /dev/null -D - -H 'Origin: https://rogerin.github.io' ${origin}/v1/models | grep -Ei '^(HTTP/|access-control-allow-origin:)'`;
  return <details className="setup-help ollama-help" open={show || mobile}>
    <summary>Como conectar ao Ollama</summary>
    {mobile && <p>127.0.0.1 aponta para este aparelho. Para usar o Ollama do Mac, abra o laboratório no próprio Mac. Para rodar aqui, selecione E4B e LiteRT-LM se houver WebGPU.</p>}
    <p><a className="model-source" href={origin + '/api/tags'} target="_blank" rel="noreferrer">Abrir API local ↗</a> na porta {port}. Se a lista não abrir, {port === 11435 ? 'confira se a sessão temporária está rodando no Terminal.' : 'inicie o aplicativo Ollama neste computador.'}</p>
    <p>Uma lista em JSON confirma que o serviço responde. O Ollama também precisa autorizar a origem do site.</p>
    {pages && safari && !mobile && <>
      <p>O <b>Safari no Mac</b> pode bloquear a conexão do site HTTPS com a API HTTP local. Se o Terminal indicar 200 com a origem autorizada, abra a mesma página no Chrome e permita o acesso local.</p>
      <Command key={port} value={`open -a "Google Chrome" 'https://rogerin.github.io/keycore-1bit-lab/?ollama=1&porta=${port}#medicina'`} />
      <p>Para continuar no Safari com WebGPU, <a className="model-source" href="./#medicina" target="_blank" rel="noreferrer">abra o E4B no navegador ↗</a> sem Ollama.</p>
    </>}
    {pages && !mobile && <>
      <details open={show}>
        <summary>Verificar a autorização do site pelo Terminal</summary>
        <p>Execute no Mac. O comando mostra só o status e a autorização de origem.</p>
        <Command key={port} value={check} />
        <p><b>403 ou ausência de Access-Control-Allow-Origin</b> indica que a resposta não liberou o site. {port === 11434 ? 'Autorize a origem no aplicativo ou use a sessão temporária.' : 'Confira se o comando da sessão está ativo na porta 11435.'}</p>
        <p><b>200 com Access-Control-Allow-Origin para https://rogerin.github.io</b> indica que a origem foi aceita. No Chrome, permita o acesso local nas configurações do site e teste novamente.</p>
        <p><b>Falha de conexão</b> indica que o Terminal não alcançou o serviço na porta {port}.</p>
      </details>
      {port === 11434 && <>
        <details>
          <summary>Corrigir o erro 403 no aplicativo do Mac</summary>
          <p>Se confiar nos sites de rogerin.github.io, execute no Terminal. A permissão vale para todos os projetos desse domínio.</p>
          <Command value={authorize} />
          <p>Encerre o Ollama pela barra de menus e reabra o aplicativo. Repita a verificação acima. O comando se aplica ao app iniciado pelo macOS.</p>
        </details>
        <h3>Conectar sem reiniciar o aplicativo</h3>
        <p>Use a porta 11435 para autorizar o GitHub Pages durante uma sessão. A troca limpa o caso e os anexos.</p>
        <button className="button-outline" type="button" onClick={() => switchPort('11435')}>Usar sessão temporária · 11435</button>
      </>}
    </>}
    {!local && <details>
      <summary>Usar uma cópia local do laboratório no Mac</summary>
      <p><a className="model-source" href="./KeyCore-IA-Lab.zip" download>Baixe o laboratório em ZIP</a> e descompacte em Downloads. No Terminal, com Python 3, execute</p>
      <Command value={'cd "$HOME/Downloads/KeyCore-IA-Lab" && python3 -m http.server 4174 --bind 127.0.0.1'} />
      <p>Com o aplicativo Ollama na porta padrão 11434, <a className="model-source" href={localLab} target="_blank" rel="noreferrer">abra a cópia local ↗</a>. Para encerrar o servidor da página, use Ctrl+C no Terminal.</p>
    </details>}
  </details>;
}
