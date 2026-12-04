import {
  buildSearchQueries,
  fetchJson,
  getCached,
  parseIdParts,
  pickBestMatch,
  setCached,
  stripHtml,
} from './common.js';

const KKPHIM_BASE = 'https://phimapi.com';
const KKPHIM_CDN_IMAGE = 'https://phimimg.com';

export const KKPHIM_CATALOGS = [
  {
    type: 'movie',
    id: 'kkphim-phim-moi',
    name: 'KKPhim — Mới Cập Nhật',
    extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
  },
  {
    type: 'series',
    id: 'kkphim-phim-bo',
    name: 'KKPhim — Phim Bộ',
    extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
  },
  {
    type: 'movie',
    id: 'kkphim-phim-le',
    name: 'KKPhim — Phim Lẻ',
    extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
  },
  {
    type: 'series',
    id: 'kkphim-hoat-hinh',
    name: 'KKPhim — Hoạt Hình',
    extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
  },
  {
    type: 'series',
    id: 'kkphim-tv-shows',
    name: 'KKPhim — TV Shows',
    extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
  },
];

function normalizeImageUrl(url, cdnBase = KKPHIM_CDN_IMAGE) {
  if (!url) return undefined;
  if (/^https?:\/\//i.test(url)) return url;
  const cleanCdn = String(cdnBase || KKPHIM_CDN_IMAGE).replace(/\/+$/, '');
  const cleanPath = String(url).replace(/^\/+/, '');
  return `${cleanCdn}/${cleanPath}`;
}

function isSeriesItem(it) {
  if (it.type === 'series' || it.type === 'hoathinh' || it.type === 'tvshows') return true;
  if (it.type === 'single') return false;
  return parseInt(it.episode_total, 10) > 1 || (it.episode_current && !/full/i.test(String(it.episode_current)));
}

function formatMetaItem(it, cdnBase) {
  const poster = normalizeImageUrl(it.poster_url || it.thumb_url, cdnBase);
  const bg = normalizeImageUrl(it.thumb_url || it.poster_url, cdnBase);
  const genres = Array.isArray(it.category) ? it.category.map(c => c.name).filter(Boolean) : [];

  return {
    id: `kkphim:${it.slug}`,
    type: isSeriesItem(it) ? 'series' : 'movie',
    name: it.name,
    originalName: it.origin_name,
    poster,
    posterShape: 'poster',
    background: bg,
    releaseInfo: [it.quality, it.lang, it.year].filter(Boolean).join(' · '),
    description: `Nguồn: KKPhim | Năm: ${it.year || 'N/A'} | Thời lượng: ${it.time || 'N/A'}\nTrạng thái: ${it.episode_current || 'HD'}\nThể loại: ${genres.join(', ') || 'N/A'}`,
  };
}

export async function fetchKKPhimCatalog(type, id, search, skip = 0) {
  const page = Math.max(1, Math.floor(skip / 20) + 1);

  if (search && search.trim()) {
    const q = search.trim();
    const cacheKey = `kkphim:search:${q}:${page}`;
    const hit = getCached(cacheKey);
    if (hit) return hit;

    const data = await fetchJson(`${KKPHIM_BASE}/v1/api/tim-kiem?keyword=${encodeURIComponent(q)}&page=${page}&limit=20`);
    const cdn = data?.data?.APP_DOMAIN_CDN_IMAGE || KKPHIM_CDN_IMAGE;
    const metas = (data?.data?.items || []).map(it => formatMetaItem(it, cdn));
    setCached(cacheKey, metas, 5 * 60 * 1000);
    return metas;
  }

  let endpoint = `${KKPHIM_BASE}/danh-sach/phim-moi-cap-nhat?page=${page}`;
  let isV1 = false;

  if (id === 'kkphim-phim-bo') {
    endpoint = `${KKPHIM_BASE}/v1/api/danh-sach/phim-bo?page=${page}&limit=20`;
    isV1 = true;
  } else if (id === 'kkphim-phim-le') {
    endpoint = `${KKPHIM_BASE}/v1/api/danh-sach/phim-le?page=${page}&limit=20`;
    isV1 = true;
  } else if (id === 'kkphim-hoat-hinh') {
    endpoint = `${KKPHIM_BASE}/v1/api/danh-sach/hoat-hinh?page=${page}&limit=20`;
    isV1 = true;
  } else if (id === 'kkphim-tv-shows') {
    endpoint = `${KKPHIM_BASE}/v1/api/danh-sach/tv-shows?page=${page}&limit=20`;
    isV1 = true;
  } else if (type === 'series') {
    endpoint = `${KKPHIM_BASE}/v1/api/danh-sach/phim-bo?page=${page}&limit=20`;
    isV1 = true;
  }

  const cacheKey = `kkphim:cat:${id}:${page}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const data = await fetchJson(endpoint);
  const items = isV1 ? data?.data?.items || [] : data?.items || [];
  const cdn = isV1 ? data?.data?.APP_DOMAIN_CDN_IMAGE || KKPHIM_CDN_IMAGE : KKPHIM_CDN_IMAGE;
  const metas = items.map(it => formatMetaItem(it, cdn));
  setCached(cacheKey, metas, 10 * 60 * 1000);
  return metas;
}

export async function fetchKKPhimDetailBySlug(slug) {
  const cacheKey = `kkphim:detail:${slug}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const data = await fetchJson(`${KKPHIM_BASE}/phim/${encodeURIComponent(slug)}`);
  if (data?.movie) {
    const payload = { movie: data.movie, episodes: data.episodes || [] };
    setCached(cacheKey, payload, 30 * 60 * 1000);
    return payload;
  }
  return null;
}

export function resolvedMetaFromKKPhimDetail(detail) {
  const m = detail?.movie;
  if (!m) return null;
  return {
    title: m.name,
    originalTitle: m.origin_name,
    year: m.year ? String(m.year) : '',
    tmdbId: m.tmdb?.id ? String(m.tmdb.id) : undefined,
    tmdbType: m.tmdb?.type || (isSeriesItem(m) ? 'tv' : 'movie'),
    imdbId: m.imdb?.id || undefined,
  };
}

async function resolveKKPhimDetail(id, type, resolved) {
  if (id.startsWith('kkphim:')) {
    const { baseId } = parseIdParts(id, 'kkphim:');
    return fetchKKPhimDetailBySlug(baseId);
  }

  if (resolved?.tmdbId) {
    const tmdbType = resolved.tmdbType || (type === 'series' ? 'tv' : 'movie');
    const cacheKey = `kkphim:tmdb:${tmdbType}:${resolved.tmdbId}`;
    const hit = getCached(cacheKey);
    if (hit) return hit;

    const byTmdb = await fetchJson(`${KKPHIM_BASE}/tmdb/${tmdbType}/${encodeURIComponent(resolved.tmdbId)}`);
    if (byTmdb?.status && byTmdb?.movie) {
      const payload = { movie: byTmdb.movie, episodes: byTmdb.episodes || [] };
      setCached(cacheKey, payload, 30 * 60 * 1000);
      return payload;
    }
  }

  for (const q of buildSearchQueries(resolved)) {
    const sd = await fetchJson(`${KKPHIM_BASE}/v1/api/tim-kiem?keyword=${encodeURIComponent(q)}&page=1&limit=10`);
    const items = sd?.data?.items;
    if (items?.length) {
      const best = pickBestMatch(items, resolved);
      if (best?.slug) return fetchKKPhimDetailBySlug(best.slug);
    }
  }

  return null;
}

export async function fetchKKPhimMeta(type, id, resolved) {
  const detail = await resolveKKPhimDetail(id, type, resolved);
  if (!detail?.movie) return null;

  const m = detail.movie;
  const seriesFlag = isSeriesItem(m);
  const genres = Array.isArray(m.category) ? m.category.map(c => c.name).filter(Boolean) : [];
  const videos = [];

  if (seriesFlag && detail.episodes?.length) {
    const firstServerData = detail.episodes[0].server_data || [];
    for (let i = 0; i < firstServerData.length; i++) {
      const ep = firstServerData[i];
      const epNum = parseInt(String(ep.name).replace(/\D/g, ''), 10) || i + 1;
      const epTitle = /^tập\s+/i.test(String(ep.name).trim()) ? String(ep.name).trim() : `Tập ${ep.name}`;
      videos.push({
        id: `kkphim:${m.slug}:1:${epNum}`,
        title: epTitle,
        season: 1,
        episode: epNum,
        released: m.created?.time || new Date().toISOString(),
      });
    }
  }

  return {
    id: `kkphim:${m.slug}`,
    type: seriesFlag ? 'series' : 'movie',
    name: m.name,
    originalName: m.origin_name,
    poster: normalizeImageUrl(m.poster_url || m.thumb_url),
    posterShape: 'poster',
    background: normalizeImageUrl(m.thumb_url || m.poster_url),
    releaseInfo: [m.quality, m.lang, m.year].filter(Boolean).join(' · '),
    year: m.year,
    genres,
    description: stripHtml(m.content),
    cast: Array.isArray(m.actor) ? m.actor : [],
    director: Array.isArray(m.director) ? m.director : [],
    videos: videos.length ? videos : undefined,
  };
}

export async function fetchKKPhimStreams({ type, id, resolved, prefetchedDetail = null }) {
  const isSeries = type === 'series';
  const parsed = id.startsWith('kkphim:') ? parseIdParts(id, 'kkphim:') : parseIdParts(id);
  const detail = prefetchedDetail || (await resolveKKPhimDetail(id, type, resolved));
  if (!detail?.movie || !detail.episodes?.length) return [];

  const streams = [];
  for (const server of detail.episodes) {
    const serverName = server.server_name || 'KKPhim';
    const items = server.server_data || [];
    if (!items.length) continue;

    const matchedEp = !isSeries
      ? items[0]
      : items.find(it => {
          if (parsed.rawEpSlug && it.slug === parsed.rawEpSlug) return true;
          const n = parseInt(String(it.name).replace(/\D/g, ''), 10);
          return n === parsed.episode;
        }) || items[parsed.episode - 1] || items[0];

    const streamUrl = matchedEp?.link_m3u8;
    if (!streamUrl) continue;

    const epLabel = /^tập\s+/i.test(String(matchedEp.name).trim()) ? String(matchedEp.name).trim() : `Tập ${matchedEp.name}`;
    streams.push({
      name: `[KKPhim] ${serverName}`,
      title: `${detail.movie.name} - ${epLabel} (${detail.movie.quality || 'HD'})`,
      url: streamUrl,
      behaviorHints: { notWebReady: true },
    });
  }

  return streams;
}
