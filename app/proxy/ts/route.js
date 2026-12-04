import { UA, corsHeaders, optionsResponse } from '@/lib/common';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const chunkUrl = request.nextUrl.searchParams.get('url');
  const ref = request.nextUrl.searchParams.get('ref') || 'https://phim.nguonc.com/';
  if (!chunkUrl) {
    return new Response('Missing url parameter', { status: 400, headers: corsHeaders() });
  }

  try {
    const upstreamRes = await fetch(chunkUrl, {
      headers: { 'User-Agent': UA, Referer: ref },
    });

    if (!upstreamRes.ok) {
      return new Response(`Upstream TS Chunk Error: ${upstreamRes.statusText}`, {
        status: upstreamRes.status,
        headers: corsHeaders(),
      });
    }

    const headers = corsHeaders({
      'Content-Type': upstreamRes.headers.get('content-type') || 'video/mp2t',
      'Cache-Control': 'public, max-age=86400, immutable',
    });
    const contentLength = upstreamRes.headers.get('content-length');
    if (contentLength) headers['Content-Length'] = contentLength;

    return new Response(upstreamRes.body, { status: 200, headers });
  } catch (err) {
    return new Response(`TS Chunk Proxy Error: ${err.message}`, { status: 502, headers: corsHeaders() });
  }
}

export async function OPTIONS() {
  return optionsResponse();
}
