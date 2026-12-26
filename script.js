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

const arriveAt = (threshold) => new IntersectionObserver((entries, observer) => entries.filter((entry) => entry.isIntersecting).forEach((entry) => {
  entry.target.classList.add("is-here");
  observer.unobserve(entry.target);
}), { threshold });

const arrivals = arriveAt(0.3);
const shutters = arriveAt(0.7);

const cover = document.getElementById("opening");
const opened = new Promise((resolve) => {
  cover.addEventListener("animationend", ({ target }) => {
    if (!target.matches(".leaf")) return;
    cover.remove();
    resolve();
  });
});

const splitLetters = (node, text) => {
  let index = 0;
  const words = text.split(" ").flatMap((word, place) => {
    const group = element("span", undefined, "word");
    group.append(...[...word].map((letter) => {
      const span = element("span", letter, "letter");
      span.style.setProperty("--index", index);
      index += 1;
      return span;
    }));
    return place ? [" ", group] : [group];
  });
  const visual = element("span");
  visual.setAttribute("aria-hidden", "true");
  visual.append(...words);
  node.replaceChildren(element("span", text, "sr-only"), visual);
};

const setText = (node, text) => {
  if (node.classList.contains("forge")) splitLetters(node, text);
  else node.textContent = text;
};

const videoObserver = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
  if (isIntersecting && !reducedMotion.matches) target.play().catch(() => {});
  else target.pause();
}), { threshold: 0.25 });

const fill = (templateId, target, items, render) => {
  const template = document.getElementById(templateId);
  target.replaceChildren(...items.map((item) => {
    const node = template.content.firstElementChild.cloneNode(true);
    render(node, item);
    return node;
  }));
};

const openGate = async () => {
  const pictures = [...cover.querySelectorAll("img")].map((image) => image.decode().catch(() => {}));
  await Promise.race([Promise.all(pictures), new Promise((resolve) => setTimeout(resolve, 4000))]);
  cover.classList.add("is-here");
};

const setupLanguageMenu = (site, apply) => {
  const root = document.getElementById("lang");
  const toggle = document.getElementById("lang-toggle");
  const menu = document.getElementById("lang-menu");
  const open = (value) => {
    menu.hidden = !value;
    toggle.setAttribute("aria-expanded", String(value));
  };
  menu.replaceChildren(...site.languages.map((language) => {
    const item = element("li");
    const button = element("button", language.name);
    Object.assign(button, { type: "button", lang: language.code });
    button.dataset.lang = language.code;
    button.addEventListener("click", () => {
      open(false);
      toggle.focus();
      apply(language.code);
    });
    item.append(button);
    return item;
  }));
  toggle.addEventListener("click", () => {
    open(menu.hidden);
    if (!menu.hidden) menu.querySelector("[aria-current]")?.focus();
  });
  document.addEventListener("click", (event) => { if (!root.contains(event.target)) open(false); });
  root.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || menu.hidden) return;
    open(false);
    toggle.focus();
  });
};

const markLanguage = (site, code, label) => {
  const language = site.languages.find((entry) => entry.code === code);
  document.getElementById("lang-current").textContent = language.label;
  document.getElementById("lang-toggle").setAttribute("aria-label", `${label}: ${language.name}`);
  document.querySelectorAll("#lang-menu button").forEach((button) => {
    if (button.dataset.lang === code) button.setAttribute("aria-current", "true");
    else button.removeAttribute("aria-current");
  });
};

const pickLanguage = (site) => {
  const codes = site.languages.map((language) => language.code);
  const browser = navigator.languages.map((code) => code.slice(0, 2));
  return [localStorage.getItem(site.storage_key), ...browser].find((code) => codes.includes(code)) ?? site.default_language;
};

const render = (site, strings, code) => {
  const text = (path, extra) => format(pick(strings, path), { studio: site.studio, ...extra });
  document.documentElement.lang = code;
  document.title = text("meta.title");
  document.querySelector('meta[name="description"]').content = text("meta.description");
  document.querySelectorAll("[data-i18n]").forEach((node) => { setText(node, text(node.dataset.i18n)); });
  document.querySelectorAll("[data-i18n-label]").forEach((node) => node.setAttribute("aria-label", text(node.dataset.i18nLabel)));
  markLanguage(site, code, text("ui.language_label"));

  fill("tpl-game", document.getElementById("game-list"), site.games, (node, game) => {
    const local = strings.games[game.id];
    const video = node.querySelector("video");
    video.poster = game.poster;
    video.src = game.video;
    videoObserver.observe(video);
    const media = node.querySelector(".game-media");
    opened.then(() => shutters.observe(media));
    const logo = node.querySelector("h3 img");
    logo.src = game.logo;
    logo.alt = game.name;
    node.querySelector(".game-tag").textContent = local.tag;
    node.querySelector(".game-partner span").textContent = text("ui.made_with");
    node.querySelector(".game-partner a").href = game.partner.url;
    Object.assign(node.querySelector(".game-partner img"), { src: game.partner.logo, alt: game.partner.name });
    node.querySelector(".game-text").textContent = local.text;
    Object.assign(node.querySelector(".btn"), { href: game.download, textContent: local.download });
    Object.assign(node.querySelector(".link"), { href: game.site, textContent: local.site });
  });

  const linkItem = (label, href) => {
    const item = element("li");
    item.append(Object.assign(element("a", label), { href }));
    return item;
  };
  const navItems = () => site.nav.map((target) => linkItem(text(`ui.nav.${target}`), `#${target}`));
  document.getElementById("nav").replaceChildren(...navItems());

  const dates = new Intl.DateTimeFormat(code, { dateStyle: "long" });
  fill("tpl-news", document.getElementById("news-list"), site.news, (node, entry) => {
    const local = strings.news[entry.id];
    node.querySelector("a").href = entry.url;
    const slabs = node.querySelector(".slabs");
    slabs.querySelector("img").src = entry.image;
    slabs.style.setProperty("--picture", `url("${new URL(entry.image, document.baseURI)}")`);
    arrivals.observe(slabs);
    Object.assign(node.querySelector("time"), { dateTime: entry.date, textContent: dates.format(new Date(`${entry.date}T12:00:00`)) });
    node.querySelector("h3").textContent = local.title;
    node.querySelector(".news-text").textContent = local.text;
    node.querySelector(".link").textContent = text("ui.read_more");
  });

  fill("tpl-help", document.getElementById("support-links"), Object.entries(site.support), (node, [key, href]) => {
    node.querySelector("a").href = href;
    splitLetters(node.querySelector(".help-title"), text(`ui.support_links.${key}`));
    node.querySelector(".help-text").textContent = text(`ui.support_text.${key}`);
  });
  document.getElementById("faq").replaceChildren(...strings.ui.faq.map(({ q, a }) => {
    const details = element("details");
    details.append(element("summary", q), element("p", a));
    return details;
  }));

  document.getElementById("footer-nav").replaceChildren(...navItems());
  document.getElementById("footer-links").replaceChildren(...site.links.map(({ key, href }) => linkItem(text(`ui.${key}`), href)));
  document.getElementById("copyright").textContent = `© ${new Date().getFullYear()} ${site.studio}. ${text("ui.rights")}`;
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
  setupLanguageMenu(site, apply);
  document.querySelectorAll("[data-site-label]").forEach((node) => node.setAttribute("aria-label", pick(site, node.dataset.siteLabel)));
  await apply(pickLanguage(site));
  await openGate();
  document.querySelectorAll(".panel").forEach((node) => arrivals.observe(node));
};

start().catch((error) => {
  cover.remove();
  document.body.dataset.error = "true";
  console.error(error);
});
