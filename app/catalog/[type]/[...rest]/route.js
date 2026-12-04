import { handleCatalogRequest } from '@/lib/addon';
import { jsonResponse, optionsResponse } from '@/lib/common';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  try {
    const { type, rest = [] } = await context.params;
    const rawId = decodeURIComponent(rest[0] || '');
    const id = rawId.replace(/\.json$/i, '');

    let search = request.nextUrl.searchParams.get('search') || '';
    let skip = parseInt(request.nextUrl.searchParams.get('skip') || '0', 10) || 0;

    if (rest.length >= 2) {
      const extraRaw = decodeURIComponent(rest.slice(1).join('/')).replace(/\.json$/i, '');
      for (const part of extraRaw.split('&')) {
        const eqIdx = part.indexOf('=');
        if (eqIdx === -1) continue;
        const k = part.slice(0, eqIdx);
        const v = part.slice(eqIdx + 1);
        if (k === 'search') search = decodeURIComponent(v);
        if (k === 'skip') skip = parseInt(v, 10) || 0;
      }
    }

    const metas = await handleCatalogRequest({ type, id, search, skip });
    return jsonResponse({ metas });
  } catch {
    return jsonResponse({ metas: [] });
  }
}

export async function OPTIONS() {
  return optionsResponse();
}
