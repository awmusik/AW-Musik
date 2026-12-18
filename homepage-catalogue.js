/* Homepage recent releases sourced from the approved public catalogue snapshot. */
(function () {
    "use strict";

    const safe = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));

    window.renderReleases = function () {
        const catalogue = window.AW_CATALOGUE;
        if (!catalogue || !Array.isArray(catalogue.releases)) return;

        const awGrid = document.getElementById("awReleaseGrid");
        const clientGrid = document.getElementById("clientReleaseGrid");
        const artists = new Map((catalogue.artists || []).map((item) => [String(item.id), item.name]));
        const labels = new Map((catalogue.labels || []).map((item) => [String(item.id), item.name]));
        const labelAliases = {
            "creative-artpieces": "sangi-music",
            "creatunes-records": "sangi-music"
        };
        const sorted = catalogue.releases.slice().sort((a, b) =>
            String(b.releaseDate || "").localeCompare(String(a.releaseDate || ""))
        );

        const artistNames = (release) => [...new Set([
            ...(release.artistIds || []), ...(release.featuredArtistIds || [])
        ].map((id) => artists.get(String(id))).filter(Boolean))];

        const labelNames = (release) => [...new Set((release.labelIds || []).map((id) => {
            const canonical = labelAliases[String(id)] || String(id);
            return labels.get(canonical);
        }).filter(Boolean))];

        const awReleases = sorted.filter((release) => (release.labelIds || []).includes("aw-musik")).slice(0, 4);
        const clientReleases = sorted.filter((release) => !(release.labelIds || []).includes("aw-musik")).slice(0, 4);

        const render = (grid, releases) => {
            if (!grid) return;
            grid.innerHTML = releases.map((release) => {
                const title = release.title || "Release";
                const slug = release.slug || String(title).toLowerCase()
                    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
                    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
                return '<div class="release-card home-release-card">' +
                    '<img src="' + safe(release.coverArt || "") + '" alt="' + safe(title) +
                    ' cover art" class="release-cover" loading="lazy">' +
                    '<div class="release-info"><div class="release-title">' + safe(title) +
                    '</div><div class="release-artist">' + safe(artistNames(release).join(", ")) +
                    '</div><div class="release-label-badge">' + safe(labelNames(release).join(", ")) +
                    '</div></div></div>';
            }).join("");
        };

        render(awGrid, awReleases);
        render(clientGrid, clientReleases);
    };
})();

// Re-render homepage cards once the live Backstage snapshot has merged.
document.addEventListener("DOMContentLoaded", function () {
    Promise.resolve(window.AW_CATALOGUE_READY).then(function () {
        if (typeof window.renderReleases === "function") window.renderReleases();
    });
});
