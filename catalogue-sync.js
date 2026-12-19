/* Fetches approved public Backstage metadata and merges it with the preserved website snapshot. */
(function () {
  "use strict";
  const data = window.AW_CATALOGUE || (window.AW_CATALOGUE = { releases: [], artists: [], labels: [], liveArtistIds: [], liveLabelIds: [] });
  const clean = v => String(v == null ? "" : v).trim();
  const norm = v => clean(v).toLocaleLowerCase().replace(/[^a-z0-9]+/g, "");
  const slugify = v => clean(v).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "catalogue-item";
  function splitArtistNames(value) { return clean(value).split(/\s*(?:,|&|\band\b)\s*/i).filter(Boolean); }
  function artistKey(value) { return splitArtistNames(value).map(norm).sort().join("|"); }
  function artistNames(r) {
    const map = new Map((data.artists || []).map(x => [String(x.id), x.name]));
    return [...new Set([...(r.artistIds || []), ...(r.featuredArtistIds || [])].map(id => map.get(String(id))).filter(Boolean))];
  }
  function resolveArtist(name) {
    let item = (data.artists || []).find(x => norm(x.name) === norm(name));
    if (!item) {
      const base = slugify(name); let id = base, n = 2;
      while ((data.artists || []).some(x => String(x.id) === id)) id = base + "-" + n++;
      item = { id, name: clean(name), slug: id }; data.artists = data.artists || []; data.artists.push(item);
    }
    data.liveArtistIds = data.liveArtistIds || [];
    if (!data.liveArtistIds.includes(String(item.id))) data.liveArtistIds.push(String(item.id));
    return item;
  }
  function resolveLabel(name) {
    const aliases = { sanskarbmusic: "sanskarmusic" };
    const key = aliases[norm(name)] || norm(name);
    let item = (data.labels || []).find(x => norm(x.name) === key ||
      (key === "sangimusic" && ["creativeartpieces", "creatunesrecords"].includes(norm(x.name))));
    if (!item) {
      const base = slugify(name); let id = base, n = 2;
      while ((data.labels || []).some(x => String(x.id) === id)) id = base + "-" + n++;
      item = { id, name: clean(name), slug: id, logo: null }; data.labels = data.labels || []; data.labels.push(item);
    }
    data.liveLabelIds = data.liveLabelIds || [];
    if (!data.liveLabelIds.includes(String(item.id))) data.liveLabelIds.push(String(item.id));
    return item;
  }
  const keyOf = (title, artist, date) => norm(title) + "|" + norm(artist) + "|" + clean(date);
  function mergeRelease(remote) {
    const artists = splitArtistNames(remote.artist).map(resolveArtist);
    const label = remote.label ? resolveLabel(remote.label) : null;
    // Match the primary artist, not featured artists: the public API's
    // release_artist field may omit featured names retained in the static snapshot.
    const primaryArtistNames = release => {
      const map = new Map((data.artists || []).map(x => [String(x.id), x.name]));
      return [...new Set((release.artistIds || []).map(id => map.get(String(id))).filter(Boolean))];
    };
    const sameTitle = release => norm(release.title) === norm(remote.title);
    const sameDate = release => clean(release.releaseDate) === clean(remote.releaseDate);
    const samePrimaryArtist = release => artistKey(primaryArtistNames(release).join(", ")) === artistKey(remote.artist);
    let exactMatches = data.releases.filter(release => sameTitle(release) && sameDate(release));
    let existing = exactMatches.length === 1 ? exactMatches[0] : null;
    if (!existing) {
      const artistMatches = data.releases.filter(release => sameTitle(release) && samePrimaryArtist(release));
      if (artistMatches.length === 1) existing = artistMatches[0];
    }
    const tracklist = (remote.tracks || []).map(t => ({ number: Number(t.number) || 1, name: clean(t.title) })).filter(t => t.name);
    const contributors = [...new Map((remote.contributors || []).map(x => clean(typeof x === "string" ? x : x.name)).filter(Boolean).map(name => [norm(name), { name }])).values()];
    if (existing) {
      existing.title = remote.title || existing.title;
      existing.releaseDate = remote.releaseDate || existing.releaseDate;
      existing.coverArt = remote.coverArt || existing.coverArt;
      if (artists.length) existing.artistIds = artists.map(x => x.id);
      if (label) existing.labelIds = [label.id];
      if (tracklist.length) existing.tracklist = tracklist;
      existing.contributors = contributors;
      existing.creditsSynced = true;
      existing.hasBackstageMetadata = true;
      return;
    }
    const base = slugify(remote.title + "-" + remote.artist); let slug = base, n = 2;
    while (data.releases.some(x => x.slug === slug)) slug = base + "-" + n++;
    data.releases.push({ id: slug, slug, title: clean(remote.title), releaseDate: remote.releaseDate || null, coverArt: remote.coverArt || null, artistIds: artists.map(x => x.id), featuredArtistIds: [], labelIds: label ? [label.id] : [], tracklist, contributors, creditsSynced: true, hasBackstageMetadata: true });
  }
  window.AW_CATALOGUE_READY = fetch("/api/catalogue", { method: "GET", headers: { Accept: "application/json" }, credentials: "same-origin" })
    .then(r => { if (!r.ok) throw new Error("Catalogue API unavailable"); return r.json(); })
    .then(payload => {
      if (!payload || !Array.isArray(payload.releases)) throw new Error("Invalid catalogue payload");
      payload.releases.forEach(mergeRelease);
      data.releases.sort((a, b) => clean(b.releaseDate).localeCompare(clean(a.releaseDate)));
      return data;
    }).catch(() => data);
})();
