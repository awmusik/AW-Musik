(function () {
  const API_URL = "/api/labels";
  const ICONS = {
    spotify: { label: "Spotify", src: "https://upload.wikimedia.org/wikipedia/commons/1/19/Spotify_logo_without_text.svg" },
    youtube_music: { label: "YouTube Music", src: "https://www.gstatic.com/youtube/img/branding/favicon/favicon_144x144.png" },
    jiosaavn: { label: "JioSaavn", src: "https://play-lh.googleusercontent.com/gUR8xEKvCngapSZGkZUgoNETAYuhhkCr0Npza-lPSjbRCM55zdS0SK_KxBj1tg2RoQ" },
    gaana: { label: "Gaana", src: "https://img.icons8.com/?size=512&id=CB8RecJzLKk2&format=png" },
    apple_music: { label: "Apple Music", src: "https://upload.wikimedia.org/wikipedia/commons/5/5f/Apple_Music_icon.svg" },
    amazon_music: { label: "Amazon Music", src: "https://upload.wikimedia.org/wikipedia/commons/9/92/Amazon_Music_logo.svg" },
    wynk: { label: "Wynk Music", src: "https://www.wynk.in/assets/images/wynk-logo.png" },
    hungama: { label: "Hungama Music", src: "https://www.hungama.com/favicon.ico" },
    youtube_channel: { label: "YouTube", src: "https://www.youtube.com/s/desktop/2e4f8b2d/img/favicon_144x144.png" },
    instagram: { label: "Instagram", src: "https://upload.wikimedia.org/wikipedia/commons/e/e7/Instagram_logo_2016.svg" },
    facebook: { label: "Facebook", src: "https://upload.wikimedia.org/wikipedia/commons/1/1b/Facebook_icon.svg" }
  };
  const CUSTOM_ICONS = {
    beatport: "https://www.svgrepo.com/show/330041/beatport.svg",
    "juno download": "https://regimeradio.com/wp-content/uploads/2019/11/JUNO_Logo.jpg"
  };

  function normalize(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  }

  function safeUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : null;
    } catch {
      return null;
    }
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
      const link = safeUrl(links[key]);
      if (!link) return;
      const item = makeIconLink(ICONS[key].label, link, ICONS[key].src);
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

  function applyLabels(labels) {
    const byName = new Map();
    labels.forEach((label) => {
      if (!label || !label.name) return;
      byName.set(normalize(label.name), label.platformLinks || {});
    });

    document.querySelectorAll(".label-card").forEach((card) => {
      const title = card.querySelector(".label-name");
      const container = card.querySelector(".platform-links");
      if (!title || !container) return;

      let key = normalize(title.textContent);
      if (key === "sanskarmusic") key = "sanskarbmusic";
      const data = byName.get(key);
      if (!data) return;

      container.replaceChildren(buildLinks(data));
      container.hidden = container.childElementCount === 0;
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
      // Keep existing static links as a graceful fallback if the API is unavailable.
    });
})();
