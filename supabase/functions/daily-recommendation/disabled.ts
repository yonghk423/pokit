// Installed builds may still call the old routes. Do not read the request body,
// check a session, touch stored recommendations or start a provider request.
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};

Deno.serve((request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  return Response.json({ error: 'unavailable' }, { status: 410, headers });
});
