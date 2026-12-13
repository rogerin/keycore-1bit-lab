// The revision, size and LFS digest belong to the portable WebGPU bundle,
// not the Google Tensor variant of the same repository.
export const HUB = 'https://huggingface.co/litert-community/medgemma-2-e4b-it-litert-lm';
const revision = '077ef7b1dcf9f25bc846966d45fbe7f9264a3ddc';
export const LITERT_FILE = 'medgemma-2-e4b-it.litertlm';
export const LITERT_URL = HUB + '/blob/' + revision + '/' + LITERT_FILE;
export const BUNDLE = {
  url: HUB + '/resolve/' + revision + '/' + LITERT_FILE,
  size: 4692606976,
  sha256: '559f7104cf562b26d201019879ab3f122b5566817915bdb3b86099c3e6f4d793',
};
const cacheName = 'keycore-medgemma-' + BUNDLE.sha256 + '.litertlm';
export type ModelSource = { kind: 'download'; token: string } | { kind: 'cache' } | { kind: 'file'; file: File };
export type CacheInfo = { cached: boolean; issue?: string };
export const noStorage = 'Armazenamento local indisponível. Use o arquivo oficial do aparelho.';
export const noSpace = 'Espaço insuficiente para salvar 4,69 GB. Libere espaço ou use um arquivo já baixado.';

export async function cacheFile(create: boolean, storage = navigator.storage) {
  const root = await storage.getDirectory();
  return root.getFileHandle(cacheName, { create });
}

export async function removeCache(storage = navigator.storage) {
  const root = await storage.getDirectory();
  await root.removeEntry(cacheName).catch(error => {
    if (error.name !== 'NotFoundError') throw error;
  });
}

export async function inspectCache(storage = navigator.storage): Promise<CacheInfo> {
  try {
    const handle = await cacheFile(false, storage);
    if ((await handle.getFile()).size === BUNDLE.size) return { cached: true };
  } catch (error) {
    if (!(error instanceof DOMException && error.name === 'NotFoundError')) return { cached: false, issue: noStorage };
  }
  if (typeof FileSystemFileHandle === 'undefined' || !FileSystemFileHandle.prototype.createWritable)
    return { cached: false, issue: noStorage };
  const estimate = await storage.estimate?.().catch(() => undefined);
  if (estimate?.quota !== undefined && estimate.quota - (estimate.usage ?? 0) < BUNDLE.size)
    return { cached: false, issue: noSpace };
  return { cached: false };
}
