const load = (path) => fetch(path, { cache: "no-cache" }).then((response) => {
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return response.json();
});

const pick = (data, path) => path.split(".").reduce((value, key) => value?.[key], data);

const format = (text, values) => String(text ?? "").replace(/\{(\w+)\}/g, (match, key) => values[key] ?? match);

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const element = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};

const watch = (callback, options) => ("IntersectionObserver" in window ? new IntersectionObserver(callback, options) : null);

const revealObserver = watch((entries, observer) => entries.filter((entry) => entry.isIntersecting).forEach((entry) => {
  entry.target.classList.add("is-visible");
  observer.unobserve(entry.target);
}), { rootMargin: "0px 0px -8% 0px" });

const videoObserver = watch((entries) => entries.forEach(({ target, isIntersecting }) => {
  if (isIntersecting && !reducedMotion.matches) target.play().catch(() => {});
  else target.pause();
}), { threshold: 0.25 });

const observeReveals = () => document.querySelectorAll(".reveal:not(.is-visible)").forEach((node) => {
  if (revealObserver) revealObserver.observe(node);
  else node.classList.add("is-visible");
});

const fill = (templateId, target, items, render) => {
  const template = document.getElementById(templateId);
  target.replaceChildren(...items.map((item, index) => {
    const node = template.content.firstElementChild.cloneNode(true);
    node.style.setProperty("--index", index);
    render(node, item);
    return node;
  }));
};

const pickLanguage = (site) => {
  const codes = site.languages.map((language) => language.code);
  const browser = navigator.languages.map((code) => code.slice(0, 2));
  return [localStorage.getItem(site.storage_key), ...browser].find((code) => codes.includes(code)) ?? site.default_language;
};

const renderTitle = (site) => {
  const title = document.getElementById("hero-title");
  title.setAttribute("aria-label", site.studio);
  title.replaceChildren(...[...site.studio].map((letter, index) => {
    const span = element("span", letter, "letter");
    span.setAttribute("aria-hidden", "true");
    span.style.setProperty("--index", index);
    return span;
  }));
};

const render = (site, strings, code) => {
  const text = (path, extra) => format(pick(strings, path), { studio: site.studio, ...extra });
  document.documentElement.lang = code;
  document.title = text("meta.title");
  document.querySelector('meta[name="description"]').content = text("meta.description");
  document.querySelectorAll("[data-i18n]").forEach((node) => { node.textContent = text(node.dataset.i18n); });
  document.querySelectorAll("[data-i18n-label]").forEach((node) => node.setAttribute("aria-label", text(node.dataset.i18nLabel)));
  document.querySelectorAll("#lang button").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.lang === code)));

  fill("tpl-game", document.getElementById("game-list"), site.games, (node, game) => {
    const local = strings.games[game.id];
    const video = node.querySelector("video");
    video.poster = game.poster;
    video.src = game.video;
    videoObserver?.observe(video);
    const logo = node.querySelector(".game-logo");
    logo.src = game.logo;
    logo.alt = game.name;
    node.querySelector(".game-tag").textContent = local.tag;
    node.querySelector(".game-text").textContent = local.text;
    Object.assign(node.querySelector(".game-download"), { href: game.download, textContent: local.download });
    Object.assign(node.querySelector(".game-site"), { href: game.site, textContent: local.site });
  });

  fill("tpl-partner", document.getElementById("partner-list"), site.partners, (node, partner) => {
    node.querySelector("a").href = partner.url;
    Object.assign(node.querySelector("img"), { src: partner.logo, alt: text("ui.logo_alt", { name: partner.name }) });
    node.querySelector(".partner-text").textContent = strings.partners[partner.id].text;
    node.querySelector(".link").textContent = text("ui.visit", { name: partner.name });
  });

  document.getElementById("footer-links").replaceChildren(...site.links.map(({ key, href }) => {
    const item = element("li");
    item.append(Object.assign(element("a", text(`ui.${key}`)), { href }));
    return item;
  }));
  observeReveals();
};

const start = async () => {
  const site = await load("data/site.json");
  const cache = new Map();
  const apply = async (code) => {
    if (!cache.has(code)) cache.set(code, load(`data/i18n/${code}.json`));
    render(site, await cache.get(code), code);
    localStorage.setItem(site.storage_key, code);
  };
  document.querySelectorAll("[data-site]").forEach((node) => { node.textContent = pick(site, node.dataset.site); });
  document.getElementById("hero-logo").setAttribute("href", site.logo);
  document.getElementById("copyright").textContent = `© ${new Date().getFullYear()} ${site.studio}`;
  document.getElementById("lang").replaceChildren(...site.languages.map((language) => {
    const button = element("button", language.label);
    Object.assign(button, { type: "button", lang: language.code });
    button.dataset.lang = language.code;
    button.setAttribute("aria-label", language.name);
    button.addEventListener("click", () => apply(language.code));
    return button;
  }));
  renderTitle(site);
  await apply(pickLanguage(site));
};

start().catch((error) => {
  document.body.dataset.error = "true";
  console.error(error);
});
