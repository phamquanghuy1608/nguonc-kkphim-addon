import { resolveExternalId } from './common.js';
import { KKPHIM_CATALOGS, fetchKKPhimCatalog, fetchKKPhimMeta, fetchKKPhimStreams } from './kkphim.js';
import { NGUONC_CATALOGS, fetchNguonCCatalog, fetchNguonCMeta, fetchNguonCStreams } from './nguonc.js';

export const MANIFEST = {
  id: 'org.nuvio.nguonc-kkphim',
  version: '1.0.0',
  name: 'NguonC/KKPhim',
  description: 'Addon gộp chung KKPhim & NguonC cho Nuvio và Stremio',
  resources: ['catalog', 'meta', 'stream'],
  types: ['movie', 'series'],
  idPrefixes: ['kkphim:', 'nguonc:', 'tt', 'tmdb:'],
  catalogs: [...KKPHIM_CATALOGS, ...NGUONC_CATALOGS],
  behaviorHints: {
    configurable: false,
    configurationRequired: false,
  },
};

export async function handleCatalogRequest({ type, id, search = '', skip = 0 }) {
  if (id.startsWith('kkphim-')) {
    return fetchKKPhimCatalog(type, id, search, skip);
  }
  if (id.startsWith('nguonc-')) {
    return fetchNguonCCatalog(type, id, search, skip);
  }
  return [];
}

export async function handleMetaRequest({ type, id }) {
  if (id.startsWith('kkphim:')) {
    return fetchKKPhimMeta(type, id, null);
  }
  if (id.startsWith('nguonc:')) {
    return fetchNguonCMeta(id, null);
  }
  if (id.startsWith('tt') || id.startsWith('tmdb:')) {
    const resolved = await resolveExternalId(id, type);
    const kkMeta = await fetchKKPhimMeta(type, id, resolved);
    if (kkMeta) return kkMeta;
    return fetchNguonCMeta(id, resolved);
  }
  return null;
}

export async function handleStreamRequest({ type, id, serverBase }) {
  if (id.startsWith('kkphim:')) {
    return fetchKKPhimStreams({ type, id, resolved: null });
  }
  if (id.startsWith('nguonc:')) {
    return fetchNguonCStreams({ type, id, resolved: null, serverBase });
  }

  const resolved = id.startsWith('tt') || id.startsWith('tmdb:')
    ? await resolveExternalId(id, type)
    : null;

  const [kkRes, ncRes] = await Promise.allSettled([
    fetchKKPhimStreams({ type, id, resolved }),
    fetchNguonCStreams({ type, id, resolved, serverBase }),
  ]);

  const streams = [];
  if (kkRes.status === 'fulfilled' && Array.isArray(kkRes.value)) {
    streams.push(...kkRes.value);
  }
  if (ncRes.status === 'fulfilled' && Array.isArray(ncRes.value)) {
    streams.push(...ncRes.value);
  }
  return streams;
}
