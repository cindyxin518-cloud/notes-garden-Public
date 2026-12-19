// The original collection keeps its IDs. New issues travel with their ten-note batch.
let pairLanguage = "en";
const pairGuide = window.MGL_PAIR_GUIDE;
const compassArt = `<svg viewBox="0 0 180 134" aria-hidden="true" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
  <circle cx="125" cy="39" r="29" fill="#ecb17b" stroke="none"/>
  <g stroke-width="1.25" opacity=".8"><path d="M7 95h51m58 0h54M16 102h45m55 0h40M45 110h34m28 0h24M34 118h43m-63-31 31-20 13 9m-29 1 11-2 9-5M111 82l29-21 29 22-18-9-9-2-9 5M21 45l7 3 6-5m0-14 8 4 9-7"/></g>
  <g stroke-width="1.4" stroke="#315648"><circle cx="88" cy="18" r="7" stroke="currentColor"/><circle cx="88" cy="70" r="45" fill="#f3edda"/><circle cx="88" cy="70" r="40"/><path d="M88 33v7m0 60v7M51 70h7m60 0h7M61 43l6 6m42 42 6 6M61 97l6-6m42-42 6-6"/>
  <path d="m88 70 16-30-8 34-24 26 8-34 24-26" fill="#f8f4e3"/><path d="m104 40-8 34-16-8Z" fill="#c56c46" stroke="#9d5838"/>
  <circle cx="88" cy="70" r="3" fill="#224b3f"/></g><path d="M59 123h61m-42 6h21"/></svg>`;

function datedPairs() {
  return [pairGuide.launch, ...(dailyQuoteData.pairs || [])].reverse()
    .map(pair => ({...pair, slug: pair.id.slice(5), date: pair.id.slice(5)}));
}

function issueDate(day, zh = false) {
  return new Intl.DateTimeFormat(zh ? "zh-CN" : "en-GB",
    {year:"numeric",month:"short",day:"numeric",timeZone:"UTC"}).format(new Date(day + "T12:00:00Z"));
}

function featureLatestPair() {
  const latest = datedPairs()[0];
  const lead = document.querySelector(".lead-pair");
  lead.querySelector(".room-kicker").textContent = "East & West   /   " + issueDate(latest.date);
  lead.querySelector("h2").textContent = latest.title;
  lead.querySelector("p:not(.room-kicker)").textContent = latest.east.author + " & " + latest.west.author;
  lead.querySelector("#coverStudy").innerHTML = compassArt;
  lead.setAttribute("href", "#pairs/" + latest.slug);
}

function showReadingPair(key, scope) {
  const {index, owners, title, sideNote} = scope;
  const e = escapeHtml;
  const zh = pairLanguage === "zh";
  const t = (en, cn) => zh ? cn : en;
  const daily = datedPairs();
  const original = library.pairs.map((record,i) =>
    ({...record, ...pairGuide.guide[record.slug], number:String(i+1).padStart(2, "0")}));
  const all = [...daily, ...original];
  const pair = all.find(p => p.slug === key) || all[0];
  const pos = all.indexOf(pair);
  const next = all[(pos+1) % all.length], previous = all[(pos+all.length-1) % all.length];
  const name = p => t(p.name,p.nameZh);
  const heading = p => t(p.title,p.zh);
  const authors = p => (p.date
    ? [p.east,p.west].map(x => t(x.author,x.authorZh))
    : p.ids.map(id => t(title(owners.get(id)),pairGuide.credits[id][0]))).join(t(" & "," × "));
  const href = p => "#pairs/" + p.slug;
  const bookLink = (slug, text) => `<a href="#book/${e(slug)}">${e(text)} <span aria-hidden="true">↗</span></a>`;
  const sourceLink = (url, text) => `<a href="${e(safeSourceUrl(url))}" target="_blank" rel="noopener noreferrer">${e(text)}</a>`;
  function passage(side) {
    const dailySide = pair.date && pair[side];
    const id = pair.date ? pair.id+"-"+side : pair.ids[side==="east" ? 0 : 1];
    let by, text, credit, background;
    if (dailySide) {
      const q = dailySide;
      by = e(t(q.author,q.authorZh));
      text = t(q.en,q.zh);
      credit = [sourceLink(q.url,t(q.work,q.workZh)), e(t(q.date,q.dateZh)), e(t(q.locator,q.locatorZh)), e(t(q.version,q.versionZh))].join(" · ");
      background = t(q.context,q.zhContext);
    } else {
      const quote = index.get(id), slug = owners.get(id), book = library.books[slug];
      const details = quote.book ? quote : sideNote(id);
      const audit = sourceAudit(quote,id);
      const [author, work, date] = pairGuide.credits[id];
      by = bookLink(slug,t(title(slug),author));
      text = t(audit?.correctedEnglish || quote.en,quote.zh);
      background = t(details.context,details.zhContext);
      if (zh) {
        const version = book.lang === "Classical Chinese" ? "古文原文" :
          book.lang === "English" ? "本站中译" : "本站据英译本转译";
        credit = [sourceLink(audit?.url || quote.url,work),e(date),version].join(" · ");
      } else {
        credit = sourceNotes(quote,book.name,id);
      }
    }
    const source = !pair.date && !zh ? credit : `<p class="quote-credit quote-source">${credit}</p>`;
    return `<article class="passage pair-passage" data-passage="${e(id)}">
      <header class="passage-head"><h3>${by}</h3>
        ${reactionButtonForId(id,"like",t("Like","喜欢"),likeIconPath)}
      </header>
      <div class="quote-body">
        <blockquote class="quote-text ${zh ? "quote-zh" : "quote-en"}">${e(text)}</blockquote>
        ${source}
      </div>
      <div class="passage-context"><h4 class="pair-label">${t("Background","作品背景")}</h4>
        <p>${e(background)}</p></div>
    </article>`;
  }
  const link = p => `<a href="${href(p)}" ${p===pair ? 'aria-current="page"' : ""} title="${e(heading(p))}">
    <span>${p.date ? p.date.slice(5).replace("-","/") : p.number}</span>${e(name(p))}</a>`;
  const groupName = section => section === "society" ? t("Economy & Society","经济与社会") : t("Ancient Wisdom","古代智慧");
  const groups = ["society","wisdom"].map(section => `<div><p class="room-kicker">${groupName(section)}</p>
    ${original.filter(p=>p.section===section).map(link).join("")}</div>`).join("");
  const date = pair.date ? issueDate(pair.date,zh) : groupName(pair.section)+" · "+pair.number;
  const art = pair.date ? compassArt : pair.slug === "price" ? readingArt.coat : pair.section === "society" ? readingArt.town : readingArt.mountain;
  const latest = t("Latest","最新一期");
  const archive = t("All readings","全部对读");
  const dailyMenu = daily.slice(0,4);
  if (pair.date && !dailyMenu.includes(pair)) dailyMenu.push(pair);
  const archiveButton = `<button class="archive-button" type="button" aria-haspopup="dialog">
      <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 5h2m3 0h11M2 10h2m3 0h11M2 15h2m3 0h11"/></svg>
      ${archive} <span>${all.length}</span></button>`;
  readingRoom.lang = zh ? "zh-Hans" : "en";
  document.title = heading(pair)+" · MiniGrowLab";
  readingRoom.innerHTML = `
    <div class="pair-layout">
      <aside class="pair-menu">
        <h2>${t("Reading pairs","经典对读")}</h2>
        ${archiveButton}
        <nav aria-label="${archive}">
          <div><p class="room-kicker">${t("Daily readings","每日对读")}</p>${dailyMenu.map(link).join("")}</div>
          ${groups}
        </nav>
      </aside>
      <div class="paired-reading">
        <div class="pair-toolbar">
          ${archiveButton}
          <div class="pair-edition"><p class="room-kicker">${t("East & West","中西对读")}</p>
          <span>${e(date)}</span></div>
          <button type="button" class="pair-language" aria-label="${t("Switch to Chinese","切换为英文")}" title="${t("Switch to Chinese","切换为英文")}">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" aria-hidden="true"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg>
            <span lang="${t("zh-Hans","en")}">${t("中文","English")}</span>
          </button>
        </div>
        <div class="pair-heading">
          <div><p class="pair-mobile-date">${e(date)}</p>
          <h1 id="roomTitle">${e(heading(pair))}</h1>
          <p class="pair-byline">${e(authors(pair))}</p></div>
          <div class="pair-art ${pair.slug==="price" ? "coat" : ""}">${art}</div>
        </div>
        <div class="passage-grid">${passage("east")}${passage("west")}</div>
        <div class="pair-essay">
          <section><h2 class="room-kicker">${t("Read together","两相对读")}</h2><p>${e(t(pair.comparison,pair.comparisonZh))}</p></section>
          <section class="pair-modern"><h2 class="room-kicker">${t("A modern parallel","现代隐喻")}</h2>
            <h3>${e(t(pair.metaphor,pair.metaphorZh))}</h3><p>${e(t(pair.modern,pair.modernZh))}</p>
          </section>
        </div>
        <aside class="question-box"><div><h2 class="room-kicker">${t("For reflection","留给你的问题")}</h2>
          <p>${e(t(pair.ask,pair.askzh))}</p></div>
        </aside>
        <nav class="pager" aria-label="${t("Browse readings","翻阅对读")}">
          <a href="${href(previous)}">← &nbsp;${e(name(previous))}</a>
          ${pos ? `<a class="to-latest" href="${href(all[0])}">${latest}</a>` : ""}
          <a href="${href(next)}">${e(name(next))}&nbsp; →</a>
        </nav>
      </div>
    </div>
    <dialog class="pair-archive" aria-labelledby="archiveHeading">
      <div class="archive-head"><h2 id="archiveHeading">${archive} · ${all.length}</h2>
        <button type="button" aria-label="${t("Close","关闭")}">×</button></div>
      <input type="search" autocomplete="off" placeholder="${t("Search a title, author or date","搜索题目、作者或日期")}" aria-label="${t("Find a reading","搜索对读")}"/>
      <div class="archive-list"></div>
    </dialog>`;
  const toggle = readingRoom.querySelector(".pair-language");
  toggle.addEventListener("click", () => {
    pairLanguage = zh ? "en" : "zh";
    showReadingPair(pair.slug,scope);
    readingRoom.querySelector(".pair-language").focus({preventScroll:true});
  });
  const dialog = readingRoom.querySelector(".pair-archive");
  const input = dialog.querySelector("input"), list = dialog.querySelector(".archive-list");
  function fillArchive() {
    const term = input.value.toLocaleLowerCase().trim();
    const matches = all.filter(p => {
      const names = p.date ? [p.east,p.west].flatMap(s=>[s.author,s.authorZh,s.work,s.workZh])
        : p.ids.flatMap(id=>[title(owners.get(id)),...pairGuide.credits[id],library.books[owners.get(id)].name]);
      return [p.title,p.zh,p.name,p.nameZh,p.date,...names].join(" ").toLocaleLowerCase().includes(term);
    });
    list.innerHTML = matches.map(p=>`<a href="${href(p)}" ${p===pair?'aria-current="page"':""}>
      <small>${e(p.date || groupName(p.section))} · ${e(name(p))}</small>
      <strong>${e(heading(p))}</strong><span>${e(authors(p))}</span></a>`).join("") || `<p>${t("No matching readings.","没有符合条件的对读。")}</p>`;
    list.scrollTop=0;
  }
  input.addEventListener("input",fillArchive);
  readingRoom.querySelectorAll(".archive-button").forEach(button=>button.addEventListener("click",()=>{
    input.value="";fillArchive();dialog.showModal();input.focus();
  }));
  dialog.querySelector("button").addEventListener("click",()=>dialog.close());
  list.addEventListener("click",event=>{ if(event.target.closest("a")) dialog.close(); });
}
