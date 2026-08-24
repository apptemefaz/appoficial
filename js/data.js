/* data.js
 * Camada de dados local do Tem&Faz. Não faz nenhuma chamada a servidor
 * externo — tudo vem dos arquivos estáticos em /data, que ficam
 * cacheados pelo service worker para uso offline.
 */
(function (global) {
  const RECIPES_PER_FILE = 1000;
  let searchIndexPromise = null;
  const fullRecipeCache = new Map();
  const fileCache = new Map();

  function basePath() {
    // permite que o app funcione tanto na raiz quanto em um subcaminho
    // (ex.: GitHub Pages de projeto: usuario.github.io/temefaz/)
    return new URL('.', document.baseURI).pathname;
  }

  async function loadIndex() {
    const res = await fetch('data/index.json');
    if (!res.ok) throw new Error('Não foi possível carregar o índice de receitas.');
    return res.json();
  }

  async function loadSearchIndex(onProgress) {
    if (searchIndexPromise) return searchIndexPromise;
    searchIndexPromise = (async () => {
      const res = await fetch('data/search-index.json');
      if (!res.ok) throw new Error('Não foi possível carregar a base de receitas.');
      const data = await res.json();
      if (onProgress) onProgress(data.length);
      return data;
    })();
    return searchIndexPromise;
  }

  function chunkFileForId(id) {
    // ids no formato tf-000123
    const n = parseInt(id.replace('tf-', ''), 10);
    const fileNum = Math.floor((n - 1) / RECIPES_PER_FILE) + 1;
    return `recipes-${String(fileNum).padStart(3, '0')}.json`;
  }

  async function loadFile(fname) {
    if (fileCache.has(fname)) return fileCache.get(fname);
    const p = fetch(`data/${fname}`).then((r) => {
      if (!r.ok) throw new Error('Não foi possível carregar as receitas.');
      return r.json();
    });
    fileCache.set(fname, p);
    return p;
  }

  async function getFullRecipe(id) {
    if (fullRecipeCache.has(id)) return fullRecipeCache.get(id);
    const fname = chunkFileForId(id);
    const list = await loadFile(fname);
    const found = list.find((r) => r.id === id);
    if (found) fullRecipeCache.set(id, found);
    return found || null;
  }

  global.TF_DATA = { loadIndex, loadSearchIndex, getFullRecipe };
})(window);
