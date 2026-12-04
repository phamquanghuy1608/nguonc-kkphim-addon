import { handleStreamRequest } from '@/lib/addon';
import { getServerBase, jsonResponse, optionsResponse } from '@/lib/common';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  try {
    const { type, id: rawId } = await context.params;
    const id = decodeURIComponent(rawId || '').replace(/\.json$/i, '');
    const serverBase = getServerBase(request);
    const streams = await handleStreamRequest({ type, id, serverBase });
    return jsonResponse({ streams });
  } catch {
    return jsonResponse({ streams: [] });
  }
}

export async function OPTIONS() {
  return optionsResponse();
}
