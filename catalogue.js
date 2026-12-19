(function () {
    "use strict";

    const data = window.AW_CATALOGUE || { releases: [], artists: [], labels: [] };
    const $ = (selector) => document.querySelector(selector);

    function text(value) {
        return String(value == null ? "" : value);
    }

    function escapeHTML(value) {
        return text(value).replace(/[&<>"']/g, (char) => ({
            "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        }[char]));
    }

    function slugify(value) {
        return text(value).normalize("NFKD").toLowerCase()
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    }

    function byName(a, b) {
        return text(a.name).localeCompare(text(b.name), undefined, { sensitivity: "base" });
    }

    function publicReleases() {
        // The build step has already restricted this payload to Live and Takedown audio releases.
        return data.releases;
    }

    function findEntity(collection, slug) {
        return collection.find((item) => (item.slug || slugify(item.name)) === slug);
    }

    function entitySlug(entity) {
        return entity.slug || slugify(entity.name);
    }

    function entityLink(type, entity) {
        return "/" + type + "/" + encodeURIComponent(entitySlug(entity));
    }

    function artistById(id) {
        return data.artists.find((artist) => String(artist.id) === String(id));
    }

    // Verified rebrand history: Creative Artpieces -> Creatunes Records -> Sangi Music.
    const LABEL_CANONICAL_IDS = {
        "creative-artpieces": "sangi-music",
        "creatunes-records": "sangi-music",
        "sangi-music": "sangi-music"
    };
    const LABEL_HISTORICAL_IDS = ["creative-artpieces", "creatunes-records"];

    function labelById(id) {
        const canonicalId = LABEL_CANONICAL_IDS[String(id)] || String(id);
        return data.labels.find((label) => String(label.id) === canonicalId);
    }

    function releaseArtists(release) {
        return [...(release.artistIds || []), ...(release.featuredArtistIds || [])]
            .map(artistById).filter(Boolean)
            .filter((artist, index, list) => list.findIndex((item) => String(item.id) === String(artist.id)) === index);
    }

    function releaseLabels(release) {
        return (release.labelIds || []).map(labelById).filter(Boolean)
            .filter((label, index, list) => list.findIndex((item) => String(item.id) === String(label.id)) === index);
    }

    function releaseHasArtist(release, artist) {
        const id = String(artist.id);
        return releaseArtists(release).some((item) => String(item.id) === id) ||
            (release.contributors || []).some((item) => item.artistId != null && String(item.artistId) === id);
    }

    function artistHasLiveRelease(artist) {
        return (data.liveArtistIds || []).includes(String(artist.id));
    }

    function labelHasLiveRelease(label) {
        if (String(label.id) === "sangi-music") {
            return ["creative-artpieces", "creatunes-records", "sangi-music"]
                .some((id) => (data.liveLabelIds || []).includes(id));
        }
        return (data.liveLabelIds || []).includes(String(label.id));
    }

    function visibleArtists() {
        return data.artists.filter(artistHasLiveRelease).sort(byName);
    }

    function visibleLabels() {
        return data.labels.filter((label) =>
            !LABEL_HISTORICAL_IDS.includes(String(label.id)) && labelHasLiveRelease(label)
        ).sort(byName);
    }

    function releaseCard(release) {
        const artists = releaseArtists(release);
        const artistNames = artists.map((artist) => artistHasLiveRelease(artist)
            ? '<a href="' + entityLink("artists", artist) + '">' + escapeHTML(artist.name) + '</a>'
            : escapeHTML(artist.name)
        ).join(", ");
        const cover = release.coverArt
            ? '<img loading="lazy" src="' + escapeHTML(release.coverArt) + '" alt="' + escapeHTML(release.title) + ' cover art">'
            : '<div class="catalogue-placeholder" aria-hidden="true">♪</div>';
        const title = release.hasBackstageMetadata === true
            ? '<a href="' + entityLink("releases", { name: release.title, slug: release.slug || slugify(release.title) }) + '">' + escapeHTML(release.title) + '</a>'
            : escapeHTML(release.title);
        return '<article class="catalogue-card">' + cover +
            '<div class="catalogue-card-body"><h3>' + title + '</h3><p>' + artistNames + '</p></div></article>';
    }

    function releaseGalleryCard(release) {
        const cover = release.coverArt
            ? '<img loading="lazy" src="' + escapeHTML(release.coverArt) + '" alt="' + escapeHTML(release.title) + ' cover art">'
            : '<div class="catalogue-gallery-placeholder" aria-hidden="true">♪</div>';
        const accessibleName = escapeHTML(release.title);
        return release.hasBackstageMetadata === true
            ? '<a class="catalogue-gallery-item" href="' + entityLink("releases", { name: release.title, slug: release.slug || slugify(release.title) }) + '" aria-label="' + accessibleName + '">' + cover + '</a>'
            : '<div class="catalogue-gallery-item" aria-label="' + accessibleName + '">' + cover + '</div>';
    }

    function renderPaginatedReleaseGallery(container, releases) {
        const pageSizeForWidth = () => {
            const width = container.clientWidth || 600;
            const columns = Math.max(2, Math.floor((width + 16) / 196));
            return columns * 2; // exactly two rows per page
        };
        let page = 0;
        const renderPage = () => {
            const pageSize = pageSizeForWidth();
            const pageCount = Math.max(1, Math.ceil(releases.length / pageSize));
            page = Math.min(page, pageCount - 1);
            const visible = releases.slice(page * pageSize, (page + 1) * pageSize);
            container.innerHTML =
                '<div class="catalogue-release-gallery">' + visible.map(releaseGalleryCard).join("") + '</div>' +
                (pageCount > 1 ? '<div class="catalogue-gallery-pagination" aria-label="Release gallery pages">' +
                    '<button type="button" class="catalogue-page-button" data-page="previous"' + (page === 0 ? ' disabled' : '') + '>Previous</button>' +
                    '<span class="catalogue-page-status">Page ' + (page + 1) + ' of ' + pageCount + '</span>' +
                    '<button type="button" class="catalogue-page-button" data-page="next"' + (page >= pageCount - 1 ? ' disabled' : '') + '>Next</button>' +
                '</div>' : '');
            const previous = container.querySelector('[data-page="previous"]');
            const next = container.querySelector('[data-page="next"]');
            if (previous) previous.addEventListener('click', () => { page--; renderPage(); });
            if (next) next.addEventListener('click', () => { page++; renderPage(); });
        };
        renderPage();
        if ("ResizeObserver" in window) {
            let resizeTimer;
            const observer = new ResizeObserver(() => {
                const oldPage = page;
                renderPage();
                if (oldPage !== page) page = 0;
            });
            observer.observe(container);
        }
    }

    function entityCard(entity, type) {
        const image = entity.image || entity.logo;
        const visual = image
            ? '<img loading="lazy" src="' + escapeHTML(image) + '" alt="' + escapeHTML(entity.name) + '">'
            : '<div class="catalogue-placeholder" aria-hidden="true">♪</div>';
        return '<article class="catalogue-card">' + visual +
            '<div class="catalogue-card-body"><h3><a href="' + entityLink(type, entity) + '">' +
            escapeHTML(entity.name) + '</a></h3></div></article>';
    }

    function setSEO(title, description, path, noindex) {
        document.title = title + " | AW Musik";
        const canonical = "https://awmusik.co.in" + path;
        let descriptionTag = $('meta[name="description"]');
        if (!descriptionTag) {
            descriptionTag = document.createElement("meta");
            descriptionTag.name = "description";
            document.head.appendChild(descriptionTag);
        }
        descriptionTag.content = description;
        let canonicalTag = $('link[rel="canonical"]');
        if (!canonicalTag) {
            canonicalTag = document.createElement("link");
            canonicalTag.rel = "canonical";
            document.head.appendChild(canonicalTag);
        }
        canonicalTag.href = canonical;
        let robots = $('meta[name="robots"]');
        if (!robots) {
            robots = document.createElement("meta");
            robots.name = "robots";
            document.head.appendChild(robots);
        }
        robots.content = noindex ? "noindex,follow" : "index,follow";
        let ogTitle = $('meta[property="og:title"]');
        if (!ogTitle) {
            ogTitle = document.createElement("meta");
            ogTitle.setAttribute("property", "og:title");
            document.head.appendChild(ogTitle);
        }
        ogTitle.content = document.title;
        let ogDescription = $('meta[property="og:description"]');
        if (!ogDescription) {
            ogDescription = document.createElement("meta");
            ogDescription.setAttribute("property", "og:description");
            document.head.appendChild(ogDescription);
        }
        ogDescription.content = description;
        let ogUrl = $('meta[property="og:url"]');
        if (!ogUrl) {
            ogUrl = document.createElement("meta");
            ogUrl.setAttribute("property", "og:url");
            document.head.appendChild(ogUrl);
        }
        ogUrl.content = canonical;
    }

    function setStructuredData(value) {
        let script = $('script[data-catalogue-schema]');
        if (!script) {
            script = document.createElement("script");
            script.type = "application/ld+json";
            script.dataset.catalogueSchema = "true";
            document.head.appendChild(script);
        }
        script.textContent = JSON.stringify(value);
    }

    function emptyState(message) {
        return '<div class="catalogue-empty"><p>' + escapeHTML(message) + '</p></div>';
    }

    function releaseListForEntity(type, entity) {
        return publicReleases().filter((release) => {
            if (type === "artists") return releaseHasArtist(release, entity);
            return releaseLabels(release).some((item) => String(item.id) === String(entity.id));
        }).sort((a, b) => text(b.releaseDate).localeCompare(text(a.releaseDate)));
    }

    function renderReleaseDirectory() {
        const section = $("#public-release-listing");
        const items = publicReleases().slice().sort((a, b) => text(b.releaseDate).localeCompare(text(a.releaseDate)));
        if (!section) return;
        section.hidden = items.length === 0;
        const legacyFilters = $(".btn-group-wrapper");
        const legacyGallery = $("#galleryContainer");
        let legacyToggle = $("#legacy-gallery-toggle");
        if (legacyFilters && legacyGallery && items.length > 0) {
            legacyFilters.hidden = true;
            legacyGallery.hidden = true;
            if (!legacyToggle) {
                legacyToggle = document.createElement("button");
                legacyToggle.id = "legacy-gallery-toggle";
                legacyToggle.type = "button";
                legacyToggle.className = "btn";
                legacyToggle.textContent = "View Legacy Cover Gallery";
                legacyToggle.addEventListener("click", () => {
                    const showGallery = legacyGallery.hidden;
                    legacyGallery.hidden = !showGallery;
                    legacyFilters.hidden = !showGallery;
                    legacyToggle.textContent = showGallery ? "Hide Legacy Cover Gallery" : "View Legacy Cover Gallery";
                });
                legacyFilters.parentNode.insertBefore(legacyToggle, legacyFilters);
            }
            legacyToggle.hidden = false;
        } else if (legacyFilters && legacyGallery) {
            legacyFilters.hidden = false;
            legacyGallery.hidden = false;
            if (legacyToggle) legacyToggle.hidden = true;
        }
        setSEO("Releases & Music Catalogue", "Explore approved releases in the AW Musik public catalogue.", "/releases", false);
        $("#catalogue-title").textContent = "Public Release Catalogue";
        $("#catalogue-description").textContent = "Browse approved public release information, artists and labels.";
        const labelSelect = $("#catalogue-label-filter");
        const labels = [...new Map(items.flatMap(releaseLabels).map((label) => [String(label.id), label])).values()].sort(byName);
        labelSelect.innerHTML = '<option value="">All labels</option>' + labels.map((label) =>
            '<option value="' + escapeHTML(String(label.id)) + '">' + escapeHTML(label.name) + '</option>'
        ).join("");
        const search = $("#catalogue-search");
        function applyFilters() {
            const query = text(search.value).trim().toLowerCase();
            const labelId = labelSelect.value;
            const filtered = items.filter((release) => {
                const searchable = [release.title, ...releaseArtists(release).map((artist) => artist.name)].join(" ").toLowerCase();
                const matchesQuery = !query || searchable.includes(query);
                const matchesLabel = !labelId || (release.labelIds || []).some((id) => String(id) === labelId);
                return matchesQuery && matchesLabel;
            });
            $("#catalogue-results").innerHTML = filtered.length
                ? filtered.map(releaseCard).join("")
                : emptyState("No releases match your search.");
        }
        search.addEventListener("input", applyFilters);
        labelSelect.addEventListener("change", applyFilters);
        applyFilters();
    }

    // Values must use the same punctuation-free format returned by normaliseLabelName().
    const AFFILIATED_LABEL_PRIORITY = [
        "awmusik", "karanartdmt", "nusstudio", "fvdigital",
        "ajinkyacreation", "starclipmusic", "dfnrecordz", "s4brecordz"
    ];

    function normaliseLabelName(value) {
        return text(value).trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
    }

    function renderLabelDirectory() {
        const main = $(".main-content");
        const legacyGrid = main && main.querySelector(".catalog-grid");
        if (!main || !legacyGrid) return;

        const existingCards = Array.from(legacyGrid.querySelectorAll(".label-card"));
        const existingNames = new Set(existingCards.map((card) =>
            normaliseLabelName(card.querySelector(".label-name")?.textContent)
        ));
        const affiliatedSection = document.createElement("section");
        affiliatedSection.className = "label-category";
        affiliatedSection.innerHTML = '<h2>AW Musik &amp; Affiliated Labels</h2><div class="catalog-grid"></div>';
        const otherSection = document.createElement("section");
        otherSection.className = "label-category";
        otherSection.innerHTML = '<h2>Other Labels</h2><div class="catalog-grid"></div>';
        const affiliatedGrid = affiliatedSection.querySelector(".catalog-grid");
        const otherGrid = otherSection.querySelector(".catalog-grid");
        const affiliateRank = (name) => {
            const index = AFFILIATED_LABEL_PRIORITY.indexOf(normaliseLabelName(name));
            return index === -1 ? Number.MAX_SAFE_INTEGER : index;
        };

        existingCards.sort((a, b) => {
            const nameA = a.querySelector(".label-name")?.textContent || "";
            const nameB = b.querySelector(".label-name")?.textContent || "";
            const rankDiff = affiliateRank(nameA) - affiliateRank(nameB);
            return rankDiff || (affiliateRank(nameA) === Number.MAX_SAFE_INTEGER ? 0 : nameA.localeCompare(nameB));
        }).forEach((card) => {
            const name = card.querySelector(".label-name")?.textContent || "";
            (affiliateRank(name) !== Number.MAX_SAFE_INTEGER ? affiliatedGrid : otherGrid).appendChild(card);
        });

        const profileItems = visibleLabels().filter((label) => !existingNames.has(normaliseLabelName(label.name)));
        profileItems.sort((a, b) => {
            const rankDiff = affiliateRank(a.name) - affiliateRank(b.name);
            return rankDiff || byName(a, b);
        });
        profileItems.forEach((label) => {
            const card = document.createElement("div");
            card.className = "label-profile-card";
            card.innerHTML = entityCard(label, "labels");
            (affiliateRank(label.name) !== Number.MAX_SAFE_INTEGER ? affiliatedGrid : otherGrid).appendChild(card);
        });

        legacyGrid.hidden = true;
        const oldCategories = main.querySelector(".label-categories");
        if (oldCategories) oldCategories.remove();
        const categories = document.createElement("div");
        categories.className = "label-categories";
        if (affiliatedGrid.children.length) categories.appendChild(affiliatedSection);
        if (otherGrid.children.length) categories.appendChild(otherSection);
        legacyGrid.insertAdjacentElement("afterend", categories);
        setSEO("Our Labels & Partners", "Explore AW Musik and affiliated labels, along with other labels in our distribution network.", "/labels", false);
    }

    function renderDirectory(type) {
        const isArtists = type === "artists";
        let items = isArtists ? visibleArtists() : visibleLabels();
        if (!isArtists) {
            const existingCards = new Set(Array.from(document.querySelectorAll(".label-card .label-name"))
                .map((node) => text(node.textContent).trim().toLowerCase()));
            items = items.filter((item) => !existingCards.has(text(item.name).toLowerCase()));
        }
        const title = isArtists ? "Artists" : "Additional Catalogue Labels";
        const description = isArtists
            ? "Explore artists and contributors featured in the AW Musik public release catalogue."
            : "Explore additional labels represented in the AW Musik public release catalogue.";
        const labelSection = isArtists ? null : $("#public-label-profiles");
        if (labelSection) labelSection.hidden = items.length === 0;
        setSEO(title, description, "/" + type, isArtists && items.length === 0);
        $("#catalogue-title").textContent = title;
        $("#catalogue-description").textContent = description;
        $("#catalogue-results").innerHTML = items.length
            ? items.map((item) => entityCard(item, type)).join("")
            : emptyState("Artist and label profiles will appear here as verified public catalogue data is added.");
    }

    function renderEntity(type, slug) {
        const isArtist = type === "artists";
        const collection = isArtist ? data.artists : data.labels;
        const entity = findEntity(collection, slug);
        const visible = entity && (isArtist ? artistHasLiveRelease(entity) : labelHasLiveRelease(entity));
        if (!visible) {
            setSEO("Profile unavailable", "This profile is not currently part of the public AW Musik catalogue.", "/" + type + "/" + slug, true);
            $("#catalogue-title").textContent = "Profile unavailable";
            $("#catalogue-description").textContent = "This profile is not currently available in the public catalogue.";
            $("#catalogue-results").innerHTML = emptyState("There is no publicly visible catalogue profile at this address.");
            return;
        }

        const releases = releaseListForEntity(type, entity);
        const image = entity.image || entity.logo;
        const profile = (image ? '<img class="catalogue-profile-image" src="' + escapeHTML(image) + '" alt="' + escapeHTML(entity.name) + '">' : "") +
            '<div class="catalogue-profile-copy"><h2>' + escapeHTML(entity.name) + '</h2>' +
            (entity.bio ? '<p>' + escapeHTML(entity.bio) + '</p>' : "") + '</div>';
        $("#catalogue-title").textContent = entity.name;
        $("#catalogue-description").textContent = entity.bio || (isArtist ? "Explore releases and label associations for " : "Explore releases and contributors associated with ") + entity.name + ".";
        $("#catalogue-profile").innerHTML = profile;

        let relatedHTML = "";
        if (isArtist) {
            const labelMap = new Map();
            releases.forEach((release) => releaseLabels(release).forEach((label) => labelMap.set(String(label.id), label)));
            const labels = [...labelMap.values()].sort(byName);
            if (labels.length) {
                relatedHTML += '<section class="catalogue-related"><h2>Labels Worked With</h2><div class="catalogue-chip-list">' +
                    labels.map((label) => labelHasLiveRelease(label)
                    ? '<a class="catalogue-chip" href="' + entityLink("labels", label) + '">' + escapeHTML(label.name) + '</a>'
                    : '<span class="catalogue-chip">' + escapeHTML(label.name) + '</span>').join("") +
                    '</div></section>';
            }
        } else {
            // Deduplicate by normalized display name across artist credits and contributor credits.
            // A contributor may reference an artist by ID on one release and only by name on another.
            const people = new Map();
            const addPerson = (person) => {
                const name = text(person && person.name).trim();
                if (!name) return;
                const key = name.normalize("NFKC").toLocaleLowerCase()
                    .replace(/[^\p{L}\p{N}]+/gu, "");
                if (!key) return;
                const existing = people.get(key);
                // Prefer the canonical artist record (with its real profile ID) over a name-only credit.
                if (!existing || (person.id != null && existing.id == null)) people.set(key, person);
            };
            releases.forEach((release) => {
                releaseArtists(release).forEach(addPerson);
                (release.contributors || []).forEach((contributor) => {
                    const person = contributor.artistId != null ? artistById(contributor.artistId) : null;
                    if (person) {
                        addPerson(person);
                        return;
                    }
                    // Backstage may store multiple contributor names in one comma-separated field.
                    text(contributor.name).split(",").map((name) => name.trim()).filter(Boolean).forEach((name) => {
                        addPerson({ name, slug: slugify(name) });
                    });
                });
            });
            const names = [...people.values()].sort(byName);
            if (names.length) {
                relatedHTML += '<section class="catalogue-related"><h2>Artists &amp; Contributors</h2><div class="catalogue-chip-list">' +
                    names.map((person) => artistHasLiveRelease(person)
                        ? '<a class="catalogue-chip" href="' + entityLink("artists", person) + '">' + escapeHTML(person.name) + '</a>'
                        : '<span class="catalogue-chip">' + escapeHTML(person.name) + '</span>').join("") +
                    '</div></section>';
            }
        }
        $("#catalogue-related").innerHTML = relatedHTML;
        $("#catalogue-results").innerHTML = '<section class="catalogue-releases"><h2>Releases</h2><div id="entity-release-gallery"></div></section>';
        renderPaginatedReleaseGallery($("#entity-release-gallery"), releases);
        setSEO(entity.name, $("#catalogue-description").textContent, "/" + type + "/" + entitySlug(entity), false);
        setStructuredData({
            "@context": "https://schema.org",
            "@type": isArtist ? "Person" : "Organization",
            "name": entity.name,
            "url": "https://awmusik.co.in/" + type + "/" + entitySlug(entity),
            "description": entity.bio || undefined,
            "image": image || undefined
        });
    }

    function renderRelease(slug) {
        const release = publicReleases().find((item) => (item.slug || slugify(item.title)) === slug);
        if (!release || release.hasBackstageMetadata !== true) {
            setSEO("Release unavailable", "Detailed release information is not currently available in the public AW Musik catalogue.", "/releases/" + slug, true);
            $("#catalogue-title").textContent = "Release unavailable";
            $("#catalogue-description").textContent = "This release is not currently available in the public catalogue.";
            $("#catalogue-results").innerHTML = emptyState("There is no publicly visible release at this address.");
            return;
        }
        const artists = releaseArtists(release);
        const labels = releaseLabels(release);
        const tracks = (release.tracklist || []).map((track, index) =>
            '<li><span>' + escapeHTML(track.number || index + 1) + '</span>' + escapeHTML(track.name) + '</li>'
        ).join("");
        const contributorPeople = new Map();
        const addContributor = (person) => {
            const name = text(person && person.name).trim();
            const key = name.normalize("NFKC").toLocaleLowerCase().replace(/\\s+/g, " ");
            if (!name || contributorPeople.has(key)) return;
            contributorPeople.set(key, person);
        };
        artists.forEach(addContributor);
        (release.contributors || []).forEach((item) => {
            const person = item.artistId != null ? artistById(item.artistId) : null;
            if (person) {
                addContributor(person);
                return;
            }
            // Split comma-separated names into individual people before de-duplication.
            text(item.name).split(",").map((name) => name.trim()).filter(Boolean).forEach((name) => {
                addContributor({ name, slug: slugify(name) });
            });
        });
        const contributorNames = [...contributorPeople.values()].sort(byName).map((person) =>
            artistHasLiveRelease(person)
                ? '<a class="catalogue-chip" href="' + entityLink("artists", person) + '">' + escapeHTML(person.name) + '</a>'
                : '<span class="catalogue-chip">' + escapeHTML(person.name) + '</span>'
        );
        const contributors = contributorNames.length
            ? '<section class="catalogue-related"><h2>Contributors</h2><div class="catalogue-chip-list">' + contributorNames.join("") + '</div></section>'
            : "";
        $("#catalogue-title").textContent = release.title;
        $("#catalogue-description").textContent = "";
        $("#catalogue-description").hidden = true;
        $("#catalogue-profile").classList.add("catalogue-release-hero");
        $("#catalogue-profile").innerHTML = (release.coverArt ? '<img class="catalogue-profile-image" src="' + escapeHTML(release.coverArt) + '" alt="' + escapeHTML(release.title) + ' cover art">' : "") +
            '<div class="catalogue-profile-copy"><h1>' + escapeHTML(release.title) + '</h1>' +
            (artists.length ? '<p class="catalogue-release-artists">' + artists.map((artist) => artistHasLiveRelease(artist)
                ? '<a href="' + entityLink("artists", artist) + '">' + escapeHTML(artist.name) + '</a>'
                : escapeHTML(artist.name)).join(", ") + '</p>' : "") +
            (labels.length ? '<p class="catalogue-release-label">' + labels.map((label) => labelHasLiveRelease(label)
                ? '<a href="' + entityLink("labels", label) + '">' + escapeHTML(label.name) + '</a>'
                : escapeHTML(label.name)).join(", ") + '</p>' : "") +
            (release.releaseDate ? '<p class="catalogue-release-date">Release Date · ' + escapeHTML(release.releaseDate) + '</p>' : "") +
            '<a class="catalogue-release-search" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=' + encodeURIComponent([release.title, ...artists.map((artist) => artist.name)].join(" ")) + '">Find This Release</a></div>';
        const showTracklist = (release.tracklist || []).length > 2;
        $("#catalogue-related").innerHTML = "";
        $("#catalogue-results").innerHTML =
            (showTracklist ? '<section class="catalogue-related"><h2>Tracklist</h2><ol class="catalogue-tracklist">' + tracks + '</ol></section>' : "") +
            contributors;
        const seoDescription = [release.title, artists.map((item) => item.name).join(", "), "Official release by AW Musik."].filter(Boolean).join(" — ");
        setSEO(release.title, seoDescription, "/releases/" + (release.slug || slugify(release.title)), false);
        setStructuredData({
            "@context": "https://schema.org",
            "@type": "MusicAlbum",
            "name": release.title,
            "url": "https://awmusik.co.in/releases/" + (release.slug || slugify(release.title)),
            "image": release.coverArt || undefined,
            "datePublished": release.releaseDate || undefined,
            "byArtist": artists.map((artist) => ({ "@type": "MusicGroup", "name": artist.name }))
        });
    }

    function canonicalPublicLabelName(value) {
        const key = text(value).toLowerCase().replace(/[^a-z0-9]/g, "");
        if (["creativeartpieces", "creatunesrecords", "sangimusic"].includes(key)) return "sangimusic";
        if (["sanskarbmusic", "sanskarmusic"].includes(key)) return "sanskarmusic";
        return key;
    }

    function linkExistingLabelCards() {
        Array.from(document.querySelectorAll(".label-card")).forEach((card) => {
            const node = card.querySelector(".label-name");
            if (!node) return;
            const currentName = text(node.textContent).trim();
            const key = canonicalPublicLabelName(currentName);
            const label = data.labels.find((item) =>
                canonicalPublicLabelName(item.name) === key && labelHasLiveRelease(item)
            );
            if (!label) return;

            const href = entityLink("labels", label);
            card.dataset.profileUrl = href;
            card.setAttribute("role", "link");
            card.setAttribute("tabindex", "0");
            card.setAttribute("aria-label", "View " + label.name + " label profile");

            if (!node.querySelector("a")) {
                node.innerHTML = '<a href="' + href + '">' + escapeHTML(label.name) + '</a>';
            }

            if (card.dataset.profileClickBound === "true") return;
            card.dataset.profileClickBound = "true";
            card.addEventListener("click", (event) => {
                if (event.target.closest("a, button")) return;
                if (card.dataset.profileUrl) location.href = card.dataset.profileUrl;
            });
            card.addEventListener("keydown", (event) => {
                if (event.target !== card || !["Enter", " "].includes(event.key)) return;
                event.preventDefault();
                if (card.dataset.profileUrl) location.href = card.dataset.profileUrl;
            });
        });
    }

    function render() {
        linkExistingLabelCards();
        document.addEventListener("aw:labels-updated", linkExistingLabelCards);
        const path = decodeURIComponent(location.pathname).replace(/\/+$/, "") || "/";
        const parts = path.split("/").filter(Boolean);
        if (parts.length === 1 && parts[0] === "releases") {
            renderReleaseDirectory();
        } else if (parts.length === 1 && parts[0] === "artists") {
            renderDirectory("artists");
        } else if (parts.length === 1 && parts[0] === "labels") {
            // The labels page has one canonical directory grid. labels-platforms.js
            // merges verified Backstage labels into it while preserving legacy cards.
            setSEO("Our Labels & Partners", "Explore AW Musik and affiliated labels, along with other labels in our distribution network.", "/labels", false);
        } else if (parts.length === 2 && (parts[0] === "artists" || parts[0] === "labels")) {
            renderEntity(parts[0], parts[1]);
        } else if (parts.length === 2 && parts[0] === "releases") {
            renderRelease(parts[1]);
        }
    }

    document.addEventListener("DOMContentLoaded", function () {
        Promise.resolve(window.AW_CATALOGUE_READY).then(render);
    });
})();
