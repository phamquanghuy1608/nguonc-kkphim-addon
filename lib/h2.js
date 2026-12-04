import http2 from 'node:http2';

const DEFAULT_TIMEOUT_MS = 12000;

function normalizeHeaders(headers = {}) {
  const out = {};
  for (const [k, v] of Object.entries(headers)) {
    if (v !== undefined && v !== null) {
      out[k.toLowerCase()] = String(v);
    }
  }
  if (!out['accept-encoding']) {
    out['accept-encoding'] = 'identity';
  }
  return out;
}

function openH2Request(urlStr, { method = 'GET', headers = {}, body, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const client = http2.connect(u.origin);
    let settled = false;

    const cleanup = () => {
      try {
        client.close();
      } catch {}
    };

    const fail = err => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const timer = setTimeout(() => fail(new Error(`HTTP/2 timeout after ${timeoutMs}ms`)), timeoutMs);
    client.on('error', err => {
      clearTimeout(timer);
      fail(err);
    });

    const reqHeaders = {
      ':method': method,
      ':path': `${u.pathname}${u.search}`,
      ...normalizeHeaders(headers),
    };
    if (body !== undefined && body !== null) {
      reqHeaders['content-length'] = String(Buffer.byteLength(body));
    }

    const req = client.request(reqHeaders);
    req.on('error', err => {
      clearTimeout(timer);
      fail(err);
    });

    req.on('response', resHeaders => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ status: Number(resHeaders[':status'] || 0), headers: resHeaders, stream: req, client });
    });

    if (body !== undefined && body !== null) {
      req.write(body);
    }
    req.end();
  });
}

export async function h2FetchBuffer(urlStr, options = {}, redirectsLeft = 3) {
  try {
    const { status, headers, stream, client } = await openH2Request(urlStr, options);
    const location = headers.location;
    if (location && [301, 302, 303, 307, 308].includes(status) && redirectsLeft > 0) {
      stream.destroy();
      client.close();
      const nextUrl = new URL(location, urlStr).href;
      const nextMethod = status === 303 ? 'GET' : options.method || 'GET';
      const nextBody = status === 303 ? undefined : options.body;
      return h2FetchBuffer(nextUrl, { ...options, method: nextMethod, body: nextBody }, redirectsLeft - 1);
    }

    const body = await new Promise((resolve, reject) => {
      const chunks = [];
      stream.on('data', chunk => chunks.push(chunk));
      stream.on('end', () => {
        client.close();
        resolve(Buffer.concat(chunks));
      });
      stream.on('error', err => {
        client.close();
        reject(err);
      });
    });

    return { ok: status >= 200 && status < 300, status, headers, body };
  } catch {
    const res = await fetch(urlStr, {
      method: options.method || 'GET',
      headers: options.headers,
      body: options.body,
    });
    const arrayBuf = await res.arrayBuffer();
    return {
      ok: res.ok,
      status: res.status,
      headers: Object.fromEntries(res.headers.entries()),
      body: Buffer.from(arrayBuf),
    };
  }
}

export async function h2FetchStream(urlStr, options = {}, redirectsLeft = 3) {
  try {
    const { status, headers, stream, client } = await openH2Request(urlStr, {
      ...options,
      timeoutMs: options.timeoutMs || 20000,
    });
    const location = headers.location;
    if (location && [301, 302, 303, 307, 308].includes(status) && redirectsLeft > 0) {
      stream.destroy();
      client.close();
      const nextUrl = new URL(location, urlStr).href;
      return h2FetchStream(nextUrl, options, redirectsLeft - 1);
    }

    const ok = status >= 200 && status < 300;
    if (!ok) {
      stream.destroy();
      client.close();
      return { ok: false, status, headers, body: null };
    }

    const webStream = new ReadableStream({
      start(controller) {
        stream.on('data', chunk => controller.enqueue(chunk));
        stream.on('end', () => {
          try {
            client.close();
          } catch {}
          controller.close();
        });
        stream.on('error', err => {
          try {
            client.close();
          } catch {}
          controller.error(err);
        });
      },
      cancel() {
        try {
          stream.destroy();
          client.close();
        } catch {}
      },
    });

    return { ok: true, status, headers, body: webStream };
  } catch {
    const res = await fetch(urlStr, {
      method: options.method || 'GET',
      headers: options.headers,
    });
    return {
      ok: res.ok,
      status: res.status,
      headers: Object.fromEntries(res.headers.entries()),
      body: res.body,
    };
  }
}
