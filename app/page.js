import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const h = await headers();
  const host = h.get('x-forwarded-host') || h.get('host') || 'localhost:3000';
  const proto = h.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https');
  const manifestUrl = `${proto}://${host}/manifest.json`;
  const nuvioEntry = JSON.stringify({ name: 'NguonC/KKPhim', url: manifestUrl }, null, 2);

  return (
    <main style={{ maxWidth: 640, margin: '48px auto', padding: '0 20px' }}>
      <div style={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 14, padding: 28 }}>
        <h1 style={{ marginTop: 0, color: '#38bdf8', fontSize: 24 }}>NguonC/KKPhim Addon</h1>
        <p style={{ color: '#94a3b8', lineHeight: 1.6 }}>
          Addon gộp chung cả <strong>KKPhim</strong> và <strong>NguonC</strong> cho Nuvio &amp; Stremio.
        </p>

        <div style={{ fontSize: 13, fontWeight: 600, color: '#cbd5e1', marginTop: 16 }}>
          Manifest URL (dán vào Nuvio / Stremio):
        </div>
        <pre style={{ background: '#0f172a', padding: 12, borderRadius: 8, overflowX: 'auto', color: '#a5f3fc', border: '1px solid #334155' }}>
          {manifestUrl}
        </pre>

        <div style={{ fontSize: 13, fontWeight: 600, color: '#cbd5e1', marginTop: 16 }}>
          Entry JSON cho Nuvio:
        </div>
        <pre style={{ background: '#0f172a', padding: 12, borderRadius: 8, overflowX: 'auto', color: '#cbd5e1', border: '1px solid #334155' }}>
          {nuvioEntry}
        </pre>

        <a
          href={`stremio://${host}/manifest.json`}
          style={{ display: 'inline-block', marginTop: 14, background: '#0284c7', color: '#fff', textDecoration: 'none', padding: '10px 18px', borderRadius: 8, fontWeight: 600 }}
        >
          Cài vào Stremio / Nuvio
        </a>
      </div>
    </main>
  );
}
