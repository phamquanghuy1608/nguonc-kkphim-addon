import { handleMetaRequest } from '@/lib/addon';
import { jsonResponse, optionsResponse } from '@/lib/common';

export const dynamic = 'force-dynamic';

export async function GET(_request, context) {
  try {
    const { type, id: rawId } = await context.params;
    const id = decodeURIComponent(rawId || '').replace(/\.json$/i, '');
    const meta = await handleMetaRequest({ type, id });
    return jsonResponse({ meta });
  } catch {
    return jsonResponse({ meta: null });
  }
}

export async function OPTIONS() {
  return optionsResponse();
}
