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

function publicImageUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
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

  if (base.protocol !== "https:" || !base.hostname.endsWith(".supabase.co")) {
    return json({ error: "Catalogue service configuration is invalid" }, 503);
  }

  const upstream = new URL("/rest/v1/releases", base);
  upstream.search = new URLSearchParams({
    select: "release_title,release_artist,release_date,cover_art_url,label_name,release_tracks(track_number,tracks(track_title,composer,lyricist))",
    ownership_type: "in.(admin,client)",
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
    const releases = rows
      .filter((row) => typeof row.release_title === "string" && row.release_title.trim())
      .map((row) => {
        const baseSlug = slugify(`${row.release_title}-${row.release_artist || ""}`) || "release";
        const occurrence = (seen.get(baseSlug) || 0) + 1;
        seen.set(baseSlug, occurrence);

        const trackRows = Array.isArray(row.release_tracks) ? row.release_tracks.slice() : [];
        trackRows.sort((a, b) => (a.track_number || 0) - (b.track_number || 0));

        const credits = new Map();
        const addCredit = (name, role) => {
          const cleanName = String(name || "").trim();
          if (!cleanName) return;
          const key = cleanName.toLocaleLowerCase();
          if (!credits.has(key)) credits.set(key, { name: cleanName, roles: [] });
          const item = credits.get(key);
          if (!item.roles.includes(role)) item.roles.push(role);
        };

        const tracks = trackRows.slice(0, 100).map((item, index) => {
          const track = item.tracks || {};
          addCredit(track.composer, "Composer");
          addCredit(track.lyricist, "Lyricist");
          return {
            number: Number(item.track_number) || index + 1,
            title: String(track.track_title || row.release_title || "")
          };
        });

        return {
          slug: occurrence === 1 ? baseSlug : `${baseSlug}-${occurrence}`,
          title: row.release_title.trim(),
          artist: String(row.release_artist || "").trim(),
          releaseDate: row.release_date || null,
          coverArt: publicImageUrl(row.cover_art_url),
          label: String(row.label_name || "").trim() || null,
          tracks,
          contributors: [...credits.values()]
        };
      });

    return json(
      { version: 2, generatedAt: new Date().toISOString(), count: releases.length, releases },
      200,
      CACHE_CONTROL
    );
  } catch {
    return json({ error: "Catalogue source is temporarily unavailable" }, 502);
  }
}
