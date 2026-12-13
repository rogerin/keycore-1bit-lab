import { createSHA256 } from 'hash-wasm';
import { BUNDLE, cacheFile, noSpace, noStorage, type ModelSource } from './medgemma-cache.ts';

export class ModelFileError extends Error {}

// Only the fixed Hub URL gets the token. Fetch strips Authorization on
// cross-origin redirects to the signed file CDN. Never persist that URL.
export async function openDownload(token: string, request = fetch) {
  if (!/^hf_[a-zA-Z0-9]+$/.test(token.trim()))
    throw new ModelFileError('Informe um token de leitura do Hugging Face que comece com hf_.');
  const response = await request(BUNDLE.url, {
    headers: { Authorization: 'Bearer ' + token.trim() },
    credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
  }).catch(() => { throw new ModelFileError('Sem conexão com o Hugging Face. Confira a rede ou use o arquivo oficial.'); });
  if (response.status === 401 || response.status === 403)
    throw new ModelFileError('Acesso negado. Confira os termos do E4B e a permissão do token para ler este modelo restrito.');
  if (response.status !== 200 || !response.body)
    throw new ModelFileError('Download indisponível (HTTP ' + response.status + '). Tente de novo ou use o arquivo oficial.');
  return response.body;
}

type Progress = (loaded: number) => void;
type Destination = Pick<FileSystemWritableFileStream, 'write' | 'close' | 'abort'>;

// Bound working memory even on mobile. Only commit the OPFS write after
// validating the complete stream. Aborting a worker discards its swap file.
export async function verifyStream(stream: ReadableStream<Uint8Array>, progress: Progress,
  destination?: Destination, expected: Pick<typeof BUNDLE, 'size' | 'sha256'> = BUNDLE) {
  const reader = stream.getReader();
  try {
    const hash = await createSHA256();
    let loaded = 0;
    let lastUpdate = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      loaded += value.byteLength;
      if (loaded > expected.size) throw new ModelFileError('O arquivo excede o tamanho do E4B oficial.');
      hash.update(value);
      if (destination) await destination.write(value as Uint8Array<ArrayBuffer>);
      if (loaded - lastUpdate >= 8 * 1024 * 1024 || loaded === expected.size) {
        progress(loaded);
        lastUpdate = loaded;
      }
    }
    if (loaded !== expected.size) throw new ModelFileError('Arquivo incompleto. Tente o download novamente.');
    if (hash.digest('hex') !== expected.sha256)
      throw new ModelFileError('O SHA-256 não confere. Remova a cópia, se houver, e baixe o arquivo oficial.');
    await destination?.close();
  } catch (error) {
    await reader.cancel().catch(() => {});
    await destination?.abort().catch(() => {});
    throw error;
  } finally { reader.releaseLock(); }
}

export async function acquireModel(source: ModelSource, progress: Progress) {
  try {
    if (source.kind === 'download') {
      const handle = await cacheFile(true);
      const stream = await openDownload(source.token);
      await verifyStream(stream, progress, await handle.createWritable());
      return await handle.getFile();
    }
    const file = source.kind === 'cache' ? await (await cacheFile(false)).getFile() : source.file;
    if (file.size !== BUNDLE.size) throw new ModelFileError('Arquivo incorreto. Use o E4B oficial de 4,69 GB.');
    await verifyStream(file.stream(), progress);
    return file;
  } catch (error) {
    if (error instanceof ModelFileError) throw error;
    if (error instanceof DOMException && error.name === 'QuotaExceededError') throw new ModelFileError(noSpace);
    if (error instanceof DOMException && error.name === 'NotAllowedError') throw new ModelFileError(noStorage);
    throw new ModelFileError(source.kind === 'download'
      ? 'Falha ao salvar o E4B. Verifique a rede, as permissões e o espaço livre ou use o arquivo oficial.'
      : 'Falha ao ler o arquivo. Confira se ele continua disponível no aparelho.');
  }
}
