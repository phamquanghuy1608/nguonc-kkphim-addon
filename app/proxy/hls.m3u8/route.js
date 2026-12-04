import { UA, corsHeaders, getServerBase, optionsResponse } from '@/lib/common';
import { h2FetchBuffer } from '@/lib/h2';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const playlistUrl = request.nextUrl.searchParams.get('url');
  const ref = request.nextUrl.searchParams.get('ref') || 'https://phim.nguonc.com/';
  if (!playlistUrl) {
    return new Response('Missing url parameter', { status: 400, headers: corsHeaders() });
  }

  try {
    const upstreamRes = await h2FetchBuffer(playlistUrl, {
      headers: { 'User-Agent': UA, Referer: ref, Accept: '*/*' },
    });

    if (!upstreamRes.ok) {
      return new Response(`Upstream Playlist Error: HTTP ${upstreamRes.status}`, {
        status: upstreamRes.status || 502,
        headers: corsHeaders(),
      });
    }

    const playlistText = upstreamRes.body.toString('utf8');
    const serverBase = getServerBase(request);

    const rewritten = playlistText
      .split('\n')
      .map(line => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return line;
        const targetUrl = /^https?:\/\//i.test(trimmed) ? trimmed : new URL(trimmed, playlistUrl).href;
        if (targetUrl.includes('.m3u8')) {
          return `${serverBase}/proxy/hls.m3u8?url=${encodeURIComponent(targetUrl)}&ref=${encodeURIComponent(ref)}`;
        }
        return `${serverBase}/proxy/ts?url=${encodeURIComponent(targetUrl)}&ref=${encodeURIComponent(ref)}`;
      })
      .join('\n');

    return new Response(rewritten, {
      status: 200,
      headers: corsHeaders({
        'Content-Type': 'application/vnd.apple.mpegurl',
        'Cache-Control': 'no-cache',
      }),
    });
  } catch (err) {
    return new Response(`HLS Proxy Error: ${err.message}`, { status: 502, headers: corsHeaders() });
  }
}

export async function OPTIONS() {
  return optionsResponse();
}
