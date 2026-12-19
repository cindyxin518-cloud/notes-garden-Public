// All views share the same passage IDs, source audit and reader controls as the garden.
const readingArt = (() => {
  const panel = (paths, view = "0 0 240 112") =>
    `<svg aria-hidden="true" viewBox="${view}" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;
  const town = panel(`
    <circle cx="158" cy="36" r="22" fill="#dfa371" stroke="none"/>
    <path d="M5 87h229M12 93h68m12 0h46m23 0h68M51 99h70m52 0h24M16 87V59l17-14 17 14v28M50 87V48l19-14 19 14v39M82 42V24h8v23m-37 5h31m-24 8h5v9h-5zm13 0h5v9h-5zm-49 5h5v8h-5zm13 0h5v8h-5z"/>
    <path d="M92 87V50h77v37M87 49l43-22 44 22H87zm10-5h66m-69 9h73m-73 29h73m-71-25h67m-64 1v21m6-21v21m10-21v21m6-21v21m10-21v21m6-21v21m10-21v21m6-21v21m10-21v21M176 87V57l20-13 22 13v30m-42-25h42m-31 6v11m8-11v11m9-11v11"/>
    <path d="M21 39l7 1 4-5m8-11 7 3 6-5m148 8 8 3 5-6M3 81h10m207-7h14" opacity=".65"/>`);
  const coat = panel(`
    <circle cx="146" cy="56" r="42" fill="#ebb17a" opacity=".84" stroke="none"/>
    <g opacity=".54"><path d="M15 124h170m-126 9h126m-165 8h95M9 49Q30 27 48 46t34-2M4 54q19-16 32-7t38 5M174 100h24m-15 6h23"/>
    <path d="M46 69v29m-4-29v29m-5-29v29M29 70h25l-4 4v21l4 4H29l4-4V74zm4 6 16 4m-16-1 16 4m-16 0 16 4m-16 0 16 4m-16 0 16 4M35 100C1 124 29 124 44 113S83 104 95 119"/></g>
    <path stroke-width="1.7" d="M102 19c-6-10 10-15 10-4 0 4-5 5-5 8v3l30 13H78l29-13"/>
    <path fill="#28584b" stroke-width="1.8" d="m92 32-23 10-22 61 14 6 18-40-8 65q33 9 72 0l-8-65 18 40 14-6-22-61-23-10-15 9z"/>
    <path stroke="#f7e9c8" d="M93 32l14 44 15-44m-31 2-6 15 11 2-6 5 17 20v60m17-102 6 15-11 2 6 5-18 20M81 94l17-5v5l-17 5zm52 0-17-5v5l17 5zM52 96l12 5m86 0 12-5"/>
    <path stroke="#f7e9c8" d="M99 35l8 13 8-13m-4 41h1m-1 11h1m-1 12h1m-1 12h1m-1 12h1" stroke-width="2.6"/>
    <path d="M131 39q19 1 30 18m-6 0 6-3 15 5 9 23-19 7-10-23z" fill="#f3e5c4" stroke="#734f35"/><circle cx="163" cy="62" r="2" fill="#734f35" stroke="none"/>
    <path d="m165 72 9-4m-7 9 9-4" stroke="#734f35"/>`, "0 0 210 151");
  const mountain = document.querySelector(".shelf-path .art").outerHTML;
  document.querySelector("#coverStudy").innerHTML = coat;
  document.querySelector("#townStudy").innerHTML = town;
  return {town, coat, mountain};
})();

function renderReadingRoom(view, key) {
  const {books, pairs} = library;
  const e = escapeHtml;
  const num = n => String(n).padStart(2, "0");
  const byBook = new Map(Object.keys(books).map(id => [id, []]));
  const index = new Map();
  for (const quote of baseQuotes) index.set(quote.id, quote);
  for (const {id, note} of getClassicNoteEntries()) index.set(id, note);
  const owners = new Map();
  for (const note of library.entries) byBook.get(note.book).push(note.id);
  for (const [slug, book] of Object.entries(books)) {
    byBook.get(slug).push(...book.archive);
    for (const id of byBook.get(slug)) owners.set(id, slug);
  }
  const link = (slug, text) => `<a href="#book/${e(slug)}">${e(text)} <span aria-hidden="true">↗</span></a>`;
  const title = slug => ["zhuangzi", "mozi", "han-feizi", "gita", "arrow"].includes(slug) ? books[slug].name : books[slug].by;
  const shelfName = shelf => shelf === "society" ? "Economy & Society" : "Ancient Wisdom";
  const shelfFor = book => book.shelf === "society" ? "society" : "wisdom";
  const pairHref = p => `#pairs/${p.slug}`;
  const pairsFor = slug => pairs.filter(p => p.ids.some(id => owners.get(id) === slug));
  const sideNote = id => pairs.map(p => p.archive?.[id]).find(Boolean);
  function openRoom(name, content) {
    document.title = name + " · MiniGrowLab";
    readingRoom.innerHTML = content;
  }
  function passage(id) {
    const quote = index.get(id);
    const slug = owners.get(id);
    const book = books[slug];
    const note = quote.book ? quote : sideNote(id);
    const translated = [
      {label:"Reading note", text:note?.zhContext},
      {label:"To consider", text:note?.zhQuestion}
    ];
    const related = pairs.find(p => p.ids.includes(id));
    const label = e(quote.title || sourceAudit(quote, id)?.locator || book.name);
    const theme = groupForQuote(quote,id);
    return `<article class="passage" data-passage="${e(id)}">
      <header class="passage-head"><h3>${label}</h3>
        <a class="passage-topic" href="#category/${encodeURIComponent(theme)}">${e(theme)}</a>
      </header>
      ${quoteReadingBody(quote, book.name, id)}
      ${note?.context ? `<p class="passage-context">${e(note.context)}</p>` : ""}
      ${!note?.question ? "" : `<p class="passage-question">${e(note.question)}</p>`}
      <div class="passage-tools">
        ${chineseTranslation(quote, "reader-" + id, translated, book.lang === "Classical Chinese")}
        ${related ? `<a href="${pairHref(related)}">Read together ↗</a>` : ""}
        ${reactionButtonForId(id, "like", "Like", likeIconPath)}
      </div>
    </article>`;
  }
  function bookCard(slug, i) {
    const book = books[slug];
    const size = byBook.get(slug).length;
    const match = pairsFor(slug)[0];
    return `<article class="shelf-volume">
      <div class="volume-order"><span>${num(i+1)} / ${e(book.when)}</span><span>${size} passages</span></div>
      <h2>${link(slug, book.name)}</h2>
      <div class="book-author">${e(book.by)}</div>
      <p>${e(book.desc)}</p>
      ${match ? `<a class="pair-hint" href="${pairHref(match)}">Pair with ${e(title(owners.get(match.ids.find(id => owners.get(id)!==slug))))} →</a>` : ""}
    </article>`;
  }
  function shelfPage(shelf) {
    const list = Object.keys(books).filter(slug => books[slug].shelf === shelf);
    const wisdom = shelf === "wisdom";
    const companions = Object.keys(books).filter(slug => books[slug].shelf === "companion");
    const headings = wisdom ? "A crooked tree, a broken wall, a coat. Start with a story and follow the question it raises." :
      "Five books on work, exchange, social pressure and the ways people come together.";
    openRoom(shelfName(shelf), `
      <div class="shelf-title">
        <div><p class="room-kicker">The classics &nbsp; / &nbsp; ${wisdom ? "01" : "02"}</p>
          <h1 id="roomTitle">${e(shelfName(shelf))}</h1>
          <p>${headings}</p>
        </div>
        <div class="title-art">${wisdom ? readingArt.mountain : readingArt.town}</div>
      </div>
      <div class="shelf-grid">${list.map(bookCard).join("")}
        <a class="to-pairs" href="${pairHref(pairs.find(p => p.section === shelf))}"><span class="room-kicker">East &amp; West</span>
        <h2>Read two classics together ↗</h2><p>${e(pairs.find(p => p.section === shelf).title)}</p></a>
      </div>
      ${wisdom ? `<section class="companions"><h2>More ancient voices</h2>
        <div>${companions.map(slug => link(slug, (["analects", "mencius","arrow","gita"].includes(slug) ? "" : books[slug].by+" · ") + books[slug].name)).join("")}</div></section>` : ""}`);
  }
  function bookPage(slug) {
    const b = books[slug], shelf = shelfFor(b), ids = byBook.get(slug);
    const related = pairsFor(slug);
    const traditionalView = ["art-of-war", "dao-de-jing"].includes(slug);
    openRoom(b.name,`
      <div class="volume-head">
        <a class="return-link" href="#${shelf}">← ${e(shelfName(shelf))}</a>
        <h1 id="roomTitle">${e(b.name)}</h1>
        <p>${e(b.by)} · ${e(b.when)} · Originally in ${e(b.lang)} · ${ids.length} ${ids.length === 1 ? "passage" : "passages"}</p>
        ${traditionalView ? `<a class="reading-link" href="#collection/${slug}">Explore the original chapters and commentary ↗</a>` : ""}
      </div>
      ${related.length ? `<nav class="book-pairs" aria-label="Related reading pairs"><strong>Read with</strong>
        ${related.map(p => `<a href="${pairHref(p)}">${e(title(owners.get(p.ids.find(id => owners.get(id) !== slug))))} · ${e(p.name)} ↗</a>`).join("")}</nav>` : ""}
      <div class="passage-grid ${ids.length === 1 ? "solo" : ""}">${ids.map(passage).join("")}</div>`);
  }
  if (view === "book" && Object.hasOwn(books,key)) bookPage(key);
  else if (view === "pairs") showReadingPair(key, {index, owners, title, sideNote});
  else shelfPage(view === "society" ? "society" : "wisdom");
}
