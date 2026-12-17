const CACHE_CONTROL = "public, max-age=60, s-maxage=300, stale-while-revalidate=3600";
const MAX_RELEASES = 500;

function slugify(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90);
}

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

export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({ error: "Method not allowed" }, 405);
  }

  const supabaseUrl = env.SUPABASE_URL;
  const secret = env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !secret) {
    return json({ error: "Catalogue service is not configured" }, 503);
  }

  let base;
  try {
    base = new URL(supabaseUrl);
  } catch {
    return json({ error: "Catalogue service configuration is invalid" }, 503);
  }

  // Restrict the upstream host to Supabase HTTPS; never accept a request-supplied URL.
  if (base.protocol !== "https:" || !base.hostname.endsWith(".supabase.co")) {
    return json({ error: "Catalogue service configuration is invalid" }, 503);
  }

  const upstream = new URL("/rest/v1/releases", base);
  upstream.search = new URLSearchParams({
    select: "release_title,release_artist,release_date,cover_art_url,label_name,release_tracks(track_number,tracks(track_title,track_artist))",
    ownership_type: "eq.admin",
    content_type: "eq.audio_release",
    status: "eq.Live",
    order: "release_date.desc.nullslast,release_title.asc",
    limit: String(MAX_RELEASES)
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

    if (!response.ok) {
      return json({ error: "Catalogue source is temporarily unavailable" }, 502);
    }

    const rows = await response.json();
    if (!Array.isArray(rows)) {
      return json({ error: "Catalogue source returned an invalid response" }, 502);
    }

    const seen = new Map();
    const releases = rows.map((row) => {
      const baseSlug = slugify(`${row.release_title}-${row.release_artist || ""}`) || "release";
      const occurrence = (seen.get(baseSlug) || 0) + 1;
      seen.set(baseSlug, occurrence);
      const slug = occurrence === 1 ? baseSlug : `${baseSlug}-${occurrence}`;

      const tracks = Array.isArray(row.release_tracks)
        ? row.release_tracks
            .slice()
            .sort((a, b) => (a.track_number || 0) - (b.track_number || 0))
            .slice(0, 100)
            .map((item, index) => ({
              number: Number(item.track_number) || index + 1,
              title: item.tracks?.track_title || row.release_title || ""
            }))
        : [];

      return {
        slug,
        title: row.release_title || "",
        artist: row.release_artist || "",
        releaseDate: row.release_date || null,
        coverArt: row.cover_art_url || null,
        label: row.label_name || null,
        tracks
      };
    });

    return json(
      { version: 1, generatedAt: new Date().toISOString(), count: releases.length, releases },
      200,
      CACHE_CONTROL
    );
  } catch {
    return json({ error: "Catalogue source is temporarily unavailable" }, 502);
  }
}
