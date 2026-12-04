import {
  UA,
  buildSearchQueries,
  fetchJson,
  getCached,
  parseIdParts,
  pickBestMatch,
  setCached,
  stripHtml,
} from './common.js';
import { h2FetchBuffer } from './h2.js';

const NGUONC_BASE = 'https://phim.nguonc.com/api';

export const NGUONC_CATALOGS = [
  {
    type: 'movie',
    id: 'nguonc-phim-moi',
    name: 'NguonC — Mới Cập Nhật',
    extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
  },
  {
    type: 'series',
    id: 'nguonc-phim-bo',
    name: 'NguonC — Phim Bộ',
    extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
  },
  {
    type: 'movie',
    id: 'nguonc-phim-le',
    name: 'NguonC — Phim Lẻ',
    extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
  },
  {
    type: 'series',
    id: 'nguonc-hoat-hinh',
    name: 'NguonC — Hoạt Hình',
    extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
  },
  {
    type: 'series',
    id: 'nguonc-tv-shows',
    name: 'NguonC — TV Shows',
    extra: [{ name: 'search', isRequired: false }, { name: 'skip', isRequired: false }],
  },
];

function formatMetaItem(it) {
  const isSeries = parseInt(it.total_episodes, 10) > 1 || (it.current_episode && !/full/i.test(String(it.current_episode)));
  const genres = it.category ? Object.values(it.category).flatMap(c => (c.list ? c.list.map(l => l.name) : [])) : [];

  return {
    id: `nguonc:${it.slug}`,
    type: isSeries ? 'series' : 'movie',
    name: it.name,
    originalName: it.original_name,
    poster: it.poster_url || it.thumb_url,
    posterShape: 'poster',
    background: it.thumb_url || it.poster_url,
    releaseInfo: [it.quality, it.language, it.year].filter(Boolean).join(' · '),
    description: `Nguồn: NguonC | Năm: ${it.year || 'N/A'} | Thời lượng: ${it.time || 'N/A'}\nTrạng thái: ${it.current_episode || 'HD'}\nThể loại: ${genres.join(', ') || 'N/A'}`,
  };
}

export async function fetchNguonCCatalog(type, id, search, skip = 0) {
  const page = Math.max(1, Math.floor(skip / 10) + 1);

  if (search && search.trim()) {
    const q = search.trim();
    const cacheKey = `nguonc:search:${q}:${page}`;
    const hit = getCached(cacheKey);
    if (hit) return hit;

    const data = await fetchJson(`${NGUONC_BASE}/films/search?keyword=${encodeURIComponent(q)}&page=${page}`);
    const metas = (data?.items || []).map(formatMetaItem);
    setCached(cacheKey, metas, 5 * 60 * 1000);
    return metas;
  }

  let path = '/films/phim-moi-cap-nhat';
  if (id === 'nguonc-phim-bo') path = '/films/danh-sach/phim-bo';
  else if (id === 'nguonc-phim-le') path = '/films/danh-sach/phim-le';
  else if (id === 'nguonc-hoat-hinh') path = '/films/danh-sach/hoat-hinh';
  else if (id === 'nguonc-tv-shows') path = '/films/danh-sach/tv-shows';
  else if (type === 'series') path = '/films/danh-sach/phim-bo';

  const cacheKey = `nguonc:cat:${path}:${page}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const data = await fetchJson(`${NGUONC_BASE}${path}?page=${page}`);
  const metas = (data?.items || []).map(formatMetaItem);
  setCached(cacheKey, metas, 10 * 60 * 1000);
  return metas;
}

async function searchNguonCSlug(resolved) {
  for (const q of buildSearchQueries(resolved)) {
    const sd = await fetchJson(`${NGUONC_BASE}/films/search?keyword=${encodeURIComponent(q)}&page=1`);
    if (sd?.items?.length) {
      const best = pickBestMatch(sd.items, resolved);
      if (best?.slug) return best.slug;
    }
  }
  return null;
}

export async function fetchNguonCDetail(slug) {
  const cacheKey = `nguonc:detail:${slug}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const data = await fetchJson(`${NGUONC_BASE}/film/${encodeURIComponent(slug)}`);
  const movie = data?.movie || null;
  if (movie) setCached(cacheKey, movie, 30 * 60 * 1000);
  return movie;
}

export function resolvedMetaFromNguonCMovie(movie) {
  if (!movie) return null;
  return {
    title: movie.name,
    originalTitle: movie.original_name,
    year: movie.year ? String(movie.year) : '',
  };
}

export async function fetchNguonCMeta(id, resolved) {
  const slug = id.startsWith('nguonc:') ? parseIdParts(id, 'nguonc:').baseId : await searchNguonCSlug(resolved);
  if (!slug) return null;

  const m = await fetchNguonCDetail(slug);
  if (!m) return null;

  const isSeries = parseInt(m.total_episodes, 10) > 1 || (m.current_episode && !/full/i.test(String(m.current_episode)));
  const genres = m.category ? Object.values(m.category).flatMap(c => (c.list ? c.list.map(l => l.name) : [])) : [];

  const videos = [];
  if (isSeries && m.episodes?.length) {
    const firstServerItems = m.episodes[0].items || [];
    for (let i = 0; i < firstServerItems.length; i++) {
      const ep = firstServerItems[i];
      const epNum = parseInt(String(ep.name).replace(/\D/g, ''), 10) || i + 1;
      videos.push({
        id: `nguonc:${slug}:1:${epNum}`,
        title: `Tập ${ep.name}`,
        season: 1,
        episode: epNum,
        released: m.created || new Date().toISOString(),
      });
    }
  }

  return {
    id: `nguonc:${slug}`,
    type: isSeries ? 'series' : 'movie',
    name: m.name,
    originalName: m.original_name,
    poster: m.poster_url || m.thumb_url,
    posterShape: 'poster',
    background: m.thumb_url || m.poster_url,
    releaseInfo: [m.quality, m.language, m.year].filter(Boolean).join(' · '),
    year: m.year,
    genres,
    description: stripHtml(m.description),
    cast: m.casts ? m.casts.split(',').map(s => s.trim()) : [],
    director: m.director ? [m.director] : [],
    videos: videos.length ? videos : undefined,
  };
}

export async function resolveStreamC(embedUrl) {
  if (!embedUrl) return null;
  const cacheKey = `streamc:${embedUrl}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  try {
    const embedOrigin = new URL(embedUrl).origin;
    const res = await h2FetchBuffer(embedUrl, {
      method: 'POST',
      headers: {
        'User-Agent': UA,
        Referer: embedUrl,
        Origin: embedOrigin,
        'Content-Type': 'application/json',
        Accept: '*/*',
      },
      body: JSON.stringify({
        action: 'bootstrap',
        referrer: 'https://phim.nguonc.com/',
        frame_origins: ['https://phim.nguonc.com'],
        request_grant: true,
        playlist_format: 'hls',
        pretty_url: true,
        path_chunks: true,
        bootstrap_format: 'aesgcm-v1',
      }),
    });

    if (!res.ok) {
      console.warn(`[StreamC HTTP ${res.status}] ${embedUrl}`);
      return null;
    }
    const env = JSON.parse(res.body.toString('utf8'));
    if (!env || env.format !== 'aesgcm-v1' || !env.data || !env.iv) {
      console.warn(`[StreamC Invalid Envelope] ${embedUrl}`);
      return null;
    }

    const cipherBytes = Buffer.from(env.data, 'base64');
    const ivBytes = Buffer.from(env.iv, 'hex');
    const s = new TextEncoder().encode('stream-bootstrap-v1\n' + embedUrl);
    const hash = await globalThis.crypto.subtle.digest('SHA-256', s);
    const key = await globalThis.crypto.subtle.importKey('raw', hash, 'AES-GCM', false, ['decrypt']);
    const decryptedBuf = await globalThis.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: ivBytes, additionalData: s, tagLength: 128 },
      key,
      cipherBytes,
    );

    const decrypted = JSON.parse(new TextDecoder('utf-8').decode(decryptedBuf));
    const playlistUrl = decrypted.preissued?.playlist;
    if (!playlistUrl) return null;

    const result = {
      playlistUrl,
      embedOrigin,
    };

    setCached(cacheKey, result, 20 * 60 * 1000);
    return result;
  } catch (err) {
    console.warn(`[StreamC Error] ${embedUrl}: ${err.message}`);
    return null;
  }
}

export async function fetchNguonCStreams({ type, id, resolved, serverBase, prefetchedMovie = null }) {
  const isSeries = type === 'series';
  let slug = null;
  let targetEpisode = 1;
  let rawEpSlug = null;

  if (id.startsWith('nguonc:')) {
    const parsed = parseIdParts(id, 'nguonc:');
    slug = parsed.baseId;
    targetEpisode = parsed.episode;
    rawEpSlug = parsed.rawEpSlug;
  } else {
    const parsed = parseIdParts(id);
    targetEpisode = parsed.episode;
    slug = await searchNguonCSlug(resolved);
  }

  if (!slug && !prefetchedMovie) return [];
  const movie = prefetchedMovie || (await fetchNguonCDetail(slug));
  if (!movie?.episodes?.length) return [];

  const resolvedServers = await Promise.all(
    movie.episodes.map(async server => {
      const serverName = server.server_name || 'NguonC';
      const items = server.items || [];
      if (!items.length) return [];

      const matchedEp = !isSeries
        ? items[0]
        : items.find(it => {
            if (rawEpSlug && it.slug === rawEpSlug) return true;
            const n = parseInt(String(it.name).replace(/\D/g, ''), 10);
            return n === targetEpisode;
          }) || items[targetEpisode - 1] || items[0];

      if (!matchedEp?.embed) return [];
      const extracted = await resolveStreamC(matchedEp.embed);
      if (!extracted?.playlistUrl) return [];

      const proxyUrl = `${serverBase}/proxy/hls.m3u8?url=${encodeURIComponent(extracted.playlistUrl)}&ref=${encodeURIComponent(extracted.embedOrigin)}`;
      return [
        {
          name: `[NguonC Direct] ${serverName}`,
          title: `${movie.name} - Tập ${matchedEp.name} (Direct Stream)`,
          url: extracted.playlistUrl,
          behaviorHints: {
            notWebReady: true,
            proxyHeaders: {
              request: {
                'User-Agent': UA,
                Referer: extracted.embedOrigin,
              },
            },
          },
        },
        {
          name: `[NguonC Proxy] ${serverName}`,
          title: `${movie.name} - Tập ${matchedEp.name} (HLS Proxy)`,
          url: proxyUrl,
          behaviorHints: { notWebReady: true },
        },
      ];
    }),
  );

  return resolvedServers.flat();
}
