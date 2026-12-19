(function () {
  const API_URL = "/api/labels";
  const ICONS = {
    spotify: { label: "Spotify", src: "https://upload.wikimedia.org/wikipedia/commons/1/19/Spotify_logo_without_text.svg" },
    youtube_music: { label: "YouTube Music", src: "https://www.gstatic.com/youtube/img/branding/favicon/favicon_144x144.png" },
    jiosaavn: { label: "JioSaavn", src: "https://play-lh.googleusercontent.com/gUR8xEKvCngapSZGkZUgoNETAYuhhkCr0Npza-lPSjbRCM55zdS0SK_KxBj1tg2RoQ" },
    gaana: { label: "Gaana", src: "https://img.icons8.com/?size=512&id=CB8RecJzLKk2&format=png" },
    amazon_music: { label: "Amazon Music", src: "https://upload.wikimedia.org/wikipedia/commons/9/92/Amazon_Music_logo.svg" },
    youtube_channel: { label: "YouTube", src: "https://www.youtube.com/s/desktop/2e4f8b2d/img/favicon_144x144.png" },
    instagram: { label: "Instagram", src: "https://upload.wikimedia.org/wikipedia/commons/e/e7/Instagram_logo_2016.svg" },
    facebook: { label: "Facebook", src: "https://upload.wikimedia.org/wikipedia/commons/1/1b/Facebook_icon.svg" }
  };
  const CUSTOM_ICONS = {
    beatport: "https://www.svgrepo.com/show/330041/beatport.svg",
    "juno download": "https://regimeradio.com/wp-content/uploads/2019/11/JUNO_Logo.jpg"
  };

  // Keep the established affiliated-label priority, then list remaining labels alphabetically.
  const AFFILIATED_LABEL_PRIORITY = [
    "awmusik", "karanartdmt", "nusstudio", "fvdigital",
    "ajinkyacreation", "starclipmusic", "dfnrecordz", "s4brecordz"
  ];

  function labelSortRank(name) {
    const index = AFFILIATED_LABEL_PRIORITY.indexOf(canonicalLabelKey(name));
    return index === -1 ? Number.MAX_SAFE_INTEGER : index;
  }

  function normalize(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  // Historical label names that belong to one current public profile.
  function canonicalLabelKey(value) {
    const key = normalize(value);
    if (["creativeartpieces", "creatunesrecords", "sangimusic"].includes(key)) return "sangimusic";
    if (["sanskarbmusic", "sanskarmusic"].includes(key)) return "sanskarmusic";
    return key;
  }

  function canonicalLabelName(value) {
    const key = canonicalLabelKey(value);
    if (key === "sangimusic") return "Sangi Music";
    if (key === "sanskarmusic") return "Sanskar Music";
    return String(value || "").trim();
  }

  function safeUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
  }

  function initials(name) {
    const words = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return "LABEL";
    if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
    return words.slice(0, 3).map((word) => word[0]).join("").toUpperCase();
  }

  function makePlaceholder(name) {
    const placeholder = document.createElement("div");
    placeholder.className = "label-logo-placeholder";
    placeholder.textContent = initials(name);
    placeholder.setAttribute("role", "img");
    placeholder.setAttribute("aria-label", name + " logo placeholder");
    return placeholder;
  }

  function ensureLogo(card, title) {
    let logo = card.querySelector(".label-logo");
    if (!logo) {
      const placeholder = makePlaceholder(title.textContent);
      title.parentNode.insertBefore(placeholder, title);
      return;
    }

    logo.alt = title.textContent.trim() + " logo";
    logo.loading = "lazy";
    logo.addEventListener("error", function () {
      if (!logo.isConnected) return;
      const fallback = makePlaceholder(title.textContent);
      if (logo.parentNode && logo.parentNode.tagName === "A") {
        logo.parentNode.replaceChild(fallback, logo);
      } else {
        logo.replaceWith(fallback);
      }
    }, { once: true });
    if (logo.complete && logo.naturalWidth === 0) {
      const fallback = makePlaceholder(title.textContent);
      if (logo.parentNode && logo.parentNode.tagName === "A") {
        logo.parentNode.replaceChild(fallback, logo);
      } else {
        logo.replaceWith(fallback);
      }
    }

    const parent = logo.parentNode;
    if (parent && parent.tagName === "A") parent.classList.add("label-logo-link");
  }

  function makeIconLink(name, url, imageUrl) {
    const safe = safeUrl(url);
    if (!safe) return null;
    const link = document.createElement("a");
    link.href = safe;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.setAttribute("aria-label", name);
    link.title = name;
    const img = document.createElement("img");
    img.src = imageUrl || "https://www.svgrepo.com/show/521654/link.svg";
    img.alt = name;
    img.loading = "lazy";
    link.appendChild(img);
    return link;
  }

  function buildLinks(data) {
    const links = data && typeof data === "object" ? data : {};
    const fragment = document.createDocumentFragment();
    Object.keys(ICONS).forEach((key) => {
      const url = safeUrl(links[key]);
      if (!url) return;
      const item = makeIconLink(ICONS[key].label, url, ICONS[key].src);
      if (item) fragment.appendChild(item);
    });
    if (Array.isArray(links.custom)) {
      links.custom.forEach((item) => {
        const name = String(item && item.name || "").trim();
        if (!name) return;
        const itemLink = makeIconLink(name, item.url, CUSTOM_ICONS[name.toLowerCase()]);
        if (itemLink) fragment.appendChild(itemLink);
      });
    }
    return fragment;
  }

  function createLabelCard(name) {
    const card = document.createElement("div");
    card.className = "label-card";
    const title = document.createElement("div");
    title.className = "label-name";
    title.textContent = name;
    const links = document.createElement("div");
    links.className = "platform-links";
    card.append(title, links);
    return card;
  }

  function applyLabels(labels) {
    const grid = document.querySelector(".main-content .catalog-grid");
    if (!grid) return;

    const existing = new Set();
    grid.querySelectorAll(".label-card .label-name").forEach((title) => {
      existing.add(canonicalLabelKey(title.textContent));
    });

    // Add one card per current label identity, preserving legacy static cards.
    labels.forEach((label) => {
      if (!label || typeof label.name !== "string" || !label.name.trim()) return;
      const key = canonicalLabelKey(label.name);
      if (existing.has(key)) return;
      grid.appendChild(createLabelCard(canonicalLabelName(label.name)));
      existing.add(key);
    });

    // Let catalogue.js attach profile navigation after Backstage cards are inserted.
    document.dispatchEvent(new CustomEvent("aw:labels-updated"));

    // Merge platform links across historical aliases instead of creating duplicate cards.
    const byName = new Map();
    labels.forEach((label) => {
      if (!label || !label.name) return;
      const key = canonicalLabelKey(label.name);
      const current = byName.get(key) || {};
      const incoming = label.platformLinks || {};
      const merged = { ...current, ...incoming };
      if (Array.isArray(current.custom) || Array.isArray(incoming.custom)) {
        const custom = [...(current.custom || []), ...(incoming.custom || [])];
        const seen = new Set();
        merged.custom = custom.filter((item) => {
          const identity = normalize(item && item.name) + "|" + String(item && item.url || "").toLowerCase();
          if (seen.has(identity)) return false;
          seen.add(identity);
          return true;
        });
      }
      byName.set(key, merged);
    });

    const cards = Array.from(grid.querySelectorAll(".label-card"));
    cards.sort((a, b) => {
      const nameA = a.querySelector(".label-name")?.textContent || "";
      const nameB = b.querySelector(".label-name")?.textContent || "";
      const rankA = labelSortRank(nameA);
      const rankB = labelSortRank(nameB);
      if (rankA !== rankB) return rankA - rankB;
      if (rankA === Number.MAX_SAFE_INTEGER) return nameA.localeCompare(nameB);
      return 0;
    });
    cards.forEach((card) => grid.appendChild(card));

    cards.forEach((card) => {
      const title = card.querySelector(".label-name");
      if (!title) return;

      ensureLogo(card, title);
      let container = card.querySelector(".platform-links");
      if (!container) {
        container = document.createElement("div");
        container.className = "platform-links";
        title.insertAdjacentElement("afterend", container);
      }

      const key = canonicalLabelKey(title.textContent);
      const data = byName.get(key) || {};
      container.replaceChildren(buildLinks(data));
    });
  }

  fetch(API_URL, { headers: { Accept: "application/json" } })
    .then((response) => {
      if (!response.ok) throw new Error("Label links unavailable");
      return response.json();
    })
    .then((payload) => {
      if (payload && Array.isArray(payload.labels)) applyLabels(payload.labels);
    })
    .catch(() => {
      // Preserve the existing static platform links when the public API is unavailable.
      // Still provide consistent logo placeholders for cards missing an image.
      document.querySelectorAll(".label-card").forEach((card) => {
        const title = card.querySelector(".label-name");
        if (title) ensureLogo(card, title);
        if (title && !card.querySelector(".platform-links")) {
          const container = document.createElement("div");
          container.className = "platform-links";
          title.insertAdjacentElement("afterend", container);
        }
      });
    });
})();