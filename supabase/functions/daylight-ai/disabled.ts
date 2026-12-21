// Both historical names still receive requests from installed builds.
// Never read an upload or start an auth, database, storage or generation request.
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization,apikey,content-type,x-client-info,x-yourday-dev-token',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json',
};

Deno.serve((request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method === 'GET' && new URL(request.url).pathname.endsWith('/health')) {
    return new Response(JSON.stringify({ ready: false, remaining: 0 }), { headers });
  }
  // A 404 can trigger a new reservation in old clients. A 410 ends the attempt.
  return new Response(JSON.stringify({ error: 'unavailable' }), { status: 410, headers });
});
