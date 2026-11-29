// Private file drop for Mast's build toolchains (R2 bucket "mast-toolchain").
// Every request needs "Authorization: Bearer <TOKEN>" (a Worker secret).
//   POST /<key>?create                      -> {uploadId}
//   PUT  /<key>?uploadId=..&part=N  (body)  -> {partNumber, etag}
//   POST /<key>?complete&uploadId=.. (JSON parts) -> {size}
//   POST /<key>?pull  {url}                 -> copies url into R2
//   GET  /<key>                             -> the file
//   DELETE /<key>
function same(a, b) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  if (x.length !== y.length) return false;
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
export default {
  async fetch(req, env) {
    if (!env.TOKEN || !same(req.headers.get('authorization') || '', `Bearer ${env.TOKEN}`))
      return new Response('no', { status: 403 });
    const url = new URL(req.url);
    const key = decodeURIComponent(url.pathname.slice(1));
    if (!key) return new Response('no key', { status: 400 });
    const q = url.searchParams;
    // POST /<key>?pull  {"url": "<presigned https URL>"}: copy a file from elsewhere into R2,
    // streamed through Cloudflare (nothing passes through the caller).
    if (req.method === 'POST' && q.has('pull')) {
      const { url: src } = await req.json();
      const r = await fetch(src);
      const len = Number(r.headers.get('content-length'));
      if (!r.ok || !len) return new Response(`source: ${r.status}`, { status: 502 });
      const obj = await env.BUCKET.put(key, r.body.pipeThrough(new FixedLengthStream(len)));
      return Response.json({ size: obj.size, etag: obj.etag });
    }
    if (req.method === 'POST' && q.has('create')) {
      const up = await env.BUCKET.createMultipartUpload(key);
      return Response.json({ uploadId: up.uploadId });
    }
    if (req.method === 'PUT' && q.has('uploadId')) {
      const up = env.BUCKET.resumeMultipartUpload(key, q.get('uploadId'));
      return Response.json(await up.uploadPart(Number(q.get('part')), req.body));
    }
    if (req.method === 'POST' && q.has('complete')) {
      const up = env.BUCKET.resumeMultipartUpload(key, q.get('uploadId'));
      const obj = await up.complete(await req.json());
      return Response.json({ size: obj.size });
    }
    if (req.method === 'GET') {
      const obj = await env.BUCKET.get(key);
      if (!obj) return new Response('not found', { status: 404 });
      return new Response(obj.body, { headers: { 'content-length': String(obj.size), 'etag': obj.httpEtag } });
    }
    if (req.method === 'DELETE') { await env.BUCKET.delete(key); return new Response('deleted'); }
    return new Response('bad request', { status: 400 });
  },
};
