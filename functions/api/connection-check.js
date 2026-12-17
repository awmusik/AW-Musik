// Temporary preview-only Supabase connection check. Remove after verification.
export async function onRequest({ request, env }) {
  const url = new URL(request.url);
  if (url.hostname !== "catalogue-profiles.aw-musik.pages.dev") {
    return new Response("Not found", { status: 404 });
  }
  if (request.method !== "GET") {
    return new Response("Method not allowed", { status: 405 });
  }

  const supabaseUrl = env.SUPABASE_URL;
  const secret = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !secret) {
    return Response.json(
      { ok: false, configured: false, message: "Preview environment variables are missing." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const endpoint = new URL("/rest/v1/releases?select=id&limit=1", supabaseUrl);
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        apikey: secret,
        Authorization: `Bearer ${secret}`,
        Accept: "application/json"
      }
    });

    return Response.json(
      {
        ok: response.ok,
        configured: true,
        reachable: true,
        authorized: response.status !== 401 && response.status !== 403,
        status: response.status,
        message: response.ok
          ? "Preview can authenticate to Supabase."
          : "Supabase responded, but the test query was not successful."
      },
      { status: response.ok ? 200 : 502, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return Response.json(
      { ok: false, configured: true, reachable: false, message: "Could not reach Supabase." },
      { status: 502, headers: { "Cache-Control": "no-store" } }
    );
  }
}
