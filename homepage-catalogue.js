/* Homepage recent releases sourced from the approved public catalogue snapshot. */
(function () {
    "use strict";

    const safe = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[ch]));

    function addPlaceholderStyles() {
        if (document.getElementById("home-cover-fallback-styles")) return;
        const style = document.createElement("style");
        style.id = "home-cover-fallback-styles";
        style.textContent = ".home-cover-placeholder{aspect-ratio:1/1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:14px;box-sizing:border-box;background:linear-gradient(145deg,#171923,#292d3b);color:#aeb7c8;text-align:center;font-size:12px;letter-spacing:.08em;font-weight:700}.home-cover-placeholder .home-cover-icon{font-size:32px;color:#75d5ff}.home-cover-placeholder .home-cover-title{max-width:100%;font-size:11px;letter-spacing:0;line-height:1.35;overflow-wrap:anywhere}";
        document.head.appendChild(style);
    }

    function coverMarkup(release, title) {
        const url = String(release.coverArt || "").trim();
        if (!/^https:\/\//i.test(url)) return '<div class="release-cover home-cover-placeholder"><span class="home-cover-icon">♪</span><span>COVER ART NOT FOUND</span><span class="home-cover-title">' + safe(title) + '</span></div>';
        return '<img src="' + safe(url) + '" alt="' + safe(title) + ' cover art" class="release-cover" loading="lazy">';
    }

    window.renderReleases = function () {
        addPlaceholderStyles();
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

        // Collapse static/API copies of the same release before selecting the
        // latest cards. Primary artist IDs avoid treating featured credits as a new release.
        const releaseIdentity = release => [
            String(release.title || "").trim().toLocaleLowerCase().replace(/[^a-z0-9]+/g, ""),
            [...(release.artistIds || [])].map(String).sort().join(","),
            String(release.releaseDate || "")
        ].join("|");
        const uniqueSorted = [...new Map(sorted.map(release => [releaseIdentity(release), release])).values()];
        const awLabelIds = new Set((catalogue.labels || [])
            .filter(label => String(label.name || "").trim().toLocaleLowerCase() === "aw musik")
            .map(label => String(label.id)));
        const isAwMusikRelease = release => (release.labelIds || []).some(id => awLabelIds.has(String(id)));

        const artistNames = (release) => [...new Set([
            ...(release.artistIds || []), ...(release.featuredArtistIds || [])
        ].map((id) => artists.get(String(id))).filter(Boolean))];

        const labelNames = (release) => [...new Set((release.labelIds || []).map((id) => {
            const canonical = labelAliases[String(id)] || String(id);
            return labels.get(canonical);
        }).filter(Boolean))];

        const awReleases = uniqueSorted.filter(isAwMusikRelease).slice(0, 4);
        const clientReleases = uniqueSorted.filter((release) => !isAwMusikRelease(release)).slice(0, 4);

        const render = (grid, releases) => {
            if (!grid) return;
            grid.innerHTML = releases.map((release) => {
                const title = release.title || "Release";
                const slug = release.slug || String(title).toLowerCase()
                    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
                    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
                return '<div class="release-card home-release-card">' +
                    coverMarkup(release, title) +
                    '<div class="release-info"><div class="release-title">' + safe(title) +
                    '</div><div class="release-artist">' + safe(artistNames(release).join(", ")) +
                    '</div><div class="release-label-badge">' + safe(labelNames(release).join(", ")) +
                    '</div></div></div>';
            }).join("");
            grid.querySelectorAll("img.release-cover").forEach((image) => {
                image.addEventListener("error", function () {
                    const placeholder = document.createElement("div");
                    placeholder.className = "release-cover home-cover-placeholder";
                    placeholder.innerHTML = '<span class="home-cover-icon">♪</span><span>COVER ART NOT FOUND</span><span class="home-cover-title">' + safe(image.alt.replace(/ cover art$/i, "")) + '</span>';
                    image.replaceWith(placeholder);
                }, { once: true });
            });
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
