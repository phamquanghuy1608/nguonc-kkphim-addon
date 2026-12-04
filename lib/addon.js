import { parseIdParts, resolveExternalId } from './common.js';
import {
  KKPHIM_CATALOGS,
  fetchKKPhimCatalog,
  fetchKKPhimDetailBySlug,
  fetchKKPhimMeta,
  fetchKKPhimStreams,
  resolvedMetaFromKKPhimDetail,
} from './kkphim.js';
import {
  NGUONC_CATALOGS,
  fetchNguonCCatalog,
  fetchNguonCDetail,
  fetchNguonCMeta,
  fetchNguonCStreams,
  resolvedMetaFromNguonCMovie,
} from './nguonc.js';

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
  let prefetchedKK = null;
  let prefetchedNC = null;
  let resolved = null;

  if (id.startsWith('kkphim:')) {
    const { baseId } = parseIdParts(id, 'kkphim:');
    prefetchedKK = await fetchKKPhimDetailBySlug(baseId);
    resolved = resolvedMetaFromKKPhimDetail(prefetchedKK);
  } else if (id.startsWith('nguonc:')) {
    const { baseId } = parseIdParts(id, 'nguonc:');
    prefetchedNC = await fetchNguonCDetail(baseId);
    resolved = resolvedMetaFromNguonCMovie(prefetchedNC);
  } else if (id.startsWith('tt') || id.startsWith('tmdb:')) {
    resolved = await resolveExternalId(id, type);
  }

  const [kkRes, ncRes] = await Promise.allSettled([
    fetchKKPhimStreams({ type, id, resolved, prefetchedDetail: prefetchedKK }),
    fetchNguonCStreams({ type, id, resolved, serverBase, prefetchedMovie: prefetchedNC }),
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
