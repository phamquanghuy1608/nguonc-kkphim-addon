import { UA, corsHeaders, optionsResponse } from '@/lib/common';
import { h2FetchStream } from '@/lib/h2';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const chunkUrl = request.nextUrl.searchParams.get('url');
  const ref = request.nextUrl.searchParams.get('ref') || 'https://phim.nguonc.com/';
  if (!chunkUrl) {
    return new Response('Missing url parameter', { status: 400, headers: corsHeaders() });
  }

  try {
    const upstreamRes = await h2FetchStream(chunkUrl, {
      headers: { 'User-Agent': UA, Referer: ref, Accept: '*/*' },
    });

    if (!upstreamRes.ok) {
      return new Response(`Upstream TS Chunk Error: HTTP ${upstreamRes.status}`, {
        status: upstreamRes.status || 502,
        headers: corsHeaders(),
      });
    }

    const headers = corsHeaders({
      'Content-Type': upstreamRes.headers['content-type'] || 'video/mp2t',
      'Cache-Control': 'public, max-age=86400, immutable',
    });
    const contentLength = upstreamRes.headers['content-length'];
    if (contentLength) headers['Content-Length'] = contentLength;

    return new Response(upstreamRes.body, { status: 200, headers });
  } catch (err) {
    return new Response(`TS Chunk Proxy Error: ${err.message}`, { status: 502, headers: corsHeaders() });
  }
}

export async function OPTIONS() {
  return optionsResponse();
}
