export const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

const CACHE_MAX = 500;
const cache = new Map();

export function getCached(key) {
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() > item.expiresAt) {
    cache.delete(key);
    return null;
  }
  return item.data;
}

export function setCached(key, data, ttlMs = 15 * 60 * 1000) {
  if (cache.size >= CACHE_MAX) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { data, expiresAt: Date.now() + ttlMs });
}

export function stripHtml(html) {
  if (!html) return '';
  return String(html)
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function corsHeaders(extra = {}) {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': '*',
    ...extra,
  };
}

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders({ 'Content-Type': 'application/json; charset=utf-8' }),
  });
}

export function optionsResponse() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export function getServerBase(request) {
  const fwdHost = request.headers.get('x-forwarded-host');
  const host = fwdHost || request.headers.get('host') || 'localhost:3000';
  const fwdProto = request.headers.get('x-forwarded-proto');
  const proto = fwdProto || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export function normalizeTitle(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function stripSeasonSuffix(value) {
  return String(value || '')
    .replace(/\s*[\(\[]\s*(?:phần|phan|season|mùa|mua|part)\s*\d+\s*[\)\]]\s*/gi, ' ')
    .replace(/\s*[-–:]\s*(?:phần|phan|season|mùa|mua|part)\s*\d+\s*$/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildSearchQueries(resolved) {
  const raw = [resolved?.title, resolved?.originalTitle].filter(Boolean);
  const out = [];
  const seen = new Set();
  for (const q of raw) {
    const clean = String(q).trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
    const stripped = stripSeasonSuffix(clean);
    if (stripped && !seen.has(stripped)) {
      seen.add(stripped);
      out.push(stripped);
    }
  }
  return out;
}

export function pickBestMatch(items, { title, originalTitle, year } = {}) {
  if (!Array.isArray(items) || !items.length) return null;
  const targets = [
    normalizeTitle(title),
    normalizeTitle(originalTitle),
    normalizeTitle(stripSeasonSuffix(title)),
    normalizeTitle(stripSeasonSuffix(originalTitle)),
  ].filter(Boolean);
  const targetYear = year ? parseInt(year, 10) : null;
  if (!targets.length) return items[0];

  let bestItem = items[0];
  let bestScore = -1;

  for (const item of items) {
    const rawName = item.name;
    const rawOrig = item.origin_name || item.original_name;
    const candidates = [
      normalizeTitle(rawName),
      normalizeTitle(rawOrig),
      normalizeTitle(stripSeasonSuffix(rawName)),
      normalizeTitle(stripSeasonSuffix(rawOrig)),
    ].filter(Boolean);

    let score = 0;
    for (const t of targets) {
      for (const c of candidates) {
        if (c === t) score = Math.max(score, 100);
        else if (c.includes(t) || t.includes(c)) score = Math.max(score, 60);
      }
    }

    if (targetYear && item.year) {
      const diff = Math.abs(parseInt(item.year, 10) - targetYear);
      if (diff === 0) score += 20;
      else if (diff === 1) score += 10;
    }

    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  return bestItem;
}

export function parseIdParts(rawId, prefix = '') {
  let clean = rawId;
  if (prefix && rawId.startsWith(prefix)) {
    clean = rawId.slice(prefix.length);
  } else {
    clean = rawId.replace(/^(?:kkphim|nguonc|tmdb):/, '');
  }
  const parts = clean.split(':');
  const baseId = parts[0];
  let season = 1;
  let episode = 1;
  let rawEpSlug = null;

  if (parts.length === 2) {
    rawEpSlug = parts[1];
    const num = parseInt(parts[1].replace(/\D/g, ''), 10);
    if (num) episode = num;
  } else if (parts.length >= 3) {
    season = parseInt(parts[1], 10) || 1;
    episode = parseInt(parts[2].replace(/\D/g, ''), 10) || 1;
    rawEpSlug = parts[2];
  }

  return { baseId, season, episode, rawEpSlug };
}

export async function fetchJson(url, options = {}, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      headers: { 'User-Agent': UA, ...(options.headers || {}) },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function resolveExternalId(id, type) {
  const cacheKey = `ext:${type}:${id.split(':').slice(0, 2).join(':')}`;
  const hit = getCached(cacheKey);
  if (hit) return hit;

  const isTv = type === 'series';
  const tmdbKey = process.env.TMDB_API_KEY || '';
  let result = null;

  if (id.startsWith('tmdb:')) {
    const tmdbId = id.replace('tmdb:', '').split(':')[0];
    result = { tmdbId, tmdbType: isTv ? 'tv' : 'movie' };
    if (tmdbKey) {
      const d = await fetchJson(`https://api.themoviedb.org/3/${result.tmdbType}/${tmdbId}?api_key=${tmdbKey}&language=vi-VN`);
      if (d) {
        result.title = d.title || d.name;
        result.originalTitle = d.original_title || d.original_name;
        result.year = (d.release_date || d.first_air_date || '').slice(0, 4);
      }
    }
  } else if (id.startsWith('tt')) {
    const imdbId = id.split(':')[0];
    if (tmdbKey) {
      const d = await fetchJson(`https://api.themoviedb.org/3/find/${imdbId}?api_key=${tmdbKey}&external_source=imdb_id`);
      const match = isTv ? d?.tv_results?.[0] : d?.movie_results?.[0];
      const fallbackMatch = match || d?.movie_results?.[0] || d?.tv_results?.[0];
      if (fallbackMatch) {
        result = {
          imdbId,
          tmdbId: String(fallbackMatch.id),
          tmdbType: fallbackMatch.title ? 'movie' : 'tv',
          title: fallbackMatch.title || fallbackMatch.name,
          originalTitle: fallbackMatch.original_title || fallbackMatch.original_name,
          year: (fallbackMatch.release_date || fallbackMatch.first_air_date || '').slice(0, 4),
        };
      }
    }

    if (!result?.title) {
      const cinemetaType = isTv ? 'series' : 'movie';
      const cm = await fetchJson(`https://v3-cinemeta.strem.io/meta/${cinemetaType}/${encodeURIComponent(imdbId)}.json`);
      const m = cm?.meta;
      if (m) {
        result = {
          imdbId,
          tmdbId: m.moviedb_id ? String(m.moviedb_id) : undefined,
          tmdbType: isTv ? 'tv' : 'movie',
          title: m.name,
          originalTitle: m.name,
          year: m.year ? String(m.year) : (m.releaseInfo ? String(m.releaseInfo).slice(0, 4) : ''),
        };
      }
    }
  }

  if (result) setCached(cacheKey, result, 60 * 60 * 1000);
  return result;
}
