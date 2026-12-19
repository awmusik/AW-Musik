const CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600";
const MAX_LABELS = 100;

function json(data, status = 200, cache = "no-store") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff"
    }
  });
}

function safeHttpsUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !url.hostname.includes(".")) return null;
    return url.href;
  } catch {
    return null;
  }
}

function cleanLinks(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const result = {};
  const allowed = [
    "spotify", "apple_music", "youtube_music", "jiosaavn",
    "amazon_music", "gaana", "wynk", "hungama",
    "youtube_channel", "instagram", "facebook"
  ];

  for (const key of allowed) {
    const url = safeHttpsUrl(value[key]);
    if (url) result[key] = url;
  }

  if (Array.isArray(value.custom)) {
    result.custom = value.custom.slice(0, 10).map((item) => ({
      name: String(item?.name || "").trim().slice(0, 40),
      url: safeHttpsUrl(item?.url)
    })).filter((item) => item.name && item.url);
  }

  return result;
}

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405);

  const supabaseUrl = env.SUPABASE_URL;
  const secret = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !secret) return json({ error: "Label service is not configured" }, 503);

  let base;
  try {
    base = new URL(supabaseUrl);
  } catch {
    return json({ error: "Label service configuration is invalid" }, 503);
  }

  if (base.protocol !== "https:" || !base.hostname.endsWith(".supabase.co")) {
    return json({ error: "Label service configuration is invalid" }, 503);
  }

  const upstream = new URL("/rest/v1/labels", base);
  upstream.search = new URLSearchParams({
    select: "label_name,platform_links",
    is_verified: "eq.true",
    ownership_type: "in.(admin,client)",
    order: "label_name.asc",
    limit: String(MAX_LABELS)
  }).toString();

  try {
    const response = await fetch(upstream, {
      method: "GET",
      headers: {
        apikey: secret,
        Authorization: `Bearer ${secret}`,
        Accept: "application/json"
      },
      signal: AbortSignal.timeout(8000)
    });

    if (!response.ok) return json({ error: "Label source is temporarily unavailable" }, 502);
    const rows = await response.json();
    if (!Array.isArray(rows)) return json({ error: "Label source returned an invalid response" }, 502);

    const labels = rows
      .filter((row) => typeof row.label_name === "string" && row.label_name.trim())
      .map((row) => ({
        name: row.label_name.trim(),
        platformLinks: cleanLinks(row.platform_links)
      }));

    return json(
      { version: 1, generatedAt: new Date().toISOString(), count: labels.length, labels },
      200,
      CACHE_CONTROL
    );
  } catch {
    return json({ error: "Label source is temporarily unavailable" }, 502);
  }
}
