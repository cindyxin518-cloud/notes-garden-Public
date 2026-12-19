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
  const mountain = '<svg class="art" viewBox="0 0 240 96" fill="none" aria-hidden="true"><circle cx="170" cy="33" r="22" fill="#e9b083"/><g stroke="#728877" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round"><path d="M5 56Q27 48 43 33T71 29Q88 41 93 39T116 45L122 49M77 36Q96 17 111 14Q118 13 143 37L173 51M123 49Q131 40 140 39Q151 39 158 45L174 50M178 49Q197 32 209 39L232 50M13 68h65m94-10h63M144 76h73m-108 4h31m-88 2h30m-55-8h36m99 13h20m-89 2h20" /><path d="M23 56q25-11 35-20M39 54l30-17m-11 19 18-11m7 4 16-18 17-9m-19 27 17-18m2 12 3-4m-46 19h35m-44 4h24" opacity=".47"/></g><path d="M91 59Q124 69 162 56L151 68Q134 73 103 69Z" fill="#285342"/><g stroke="#285342" stroke-linecap="round"><path d="M130 61V29L109 60Z" fill="#f3f0e0"/><path d="M133 36l13 22h-13ZM100 74h59"/></g></svg>';


  return {town, coat, mountain};
})();

const paired=id=>library.pairs.find(p=>p.ids.includes(id));
const sideNote=id=>paired(id)?.archive?.[id];
const bookTitle=slug=>["zhuangzi","mozi","han-feizi","arrow","gita","mencius","analects"].includes(slug)?bookData(slug).name:bookData(slug).by;
const shelfFor=slug=>library.books[slug].shelf;
const pairsFor=slug=>library.pairs.filter(p=>p.ids.some(id=>owners.get(id)===slug));
const relatedName=(p,slug)=>bookTitle(owners.get(p.ids.find(id=>owners.get(id)!==slug)));
const pairName=p=>L(p.name,pairGuide.guide[p.slug].nameZh);
function bookCard(slug,i){
 const b=bookData(slug),n=contents.get(slug).length,other=pairsFor(slug)[0];
 return `<article class="shelf-volume">
  <div class="volume-order"><span>${num(i+1)} / ${e(b.when)}</span><span>${n} ${L(n===1?"passage":"passages","篇选段")}</span></div>
  <h2><a href="#book/${slug}">${e(b.name)} ${tagArrow}</a></h2>
  <div class="book-author">${e(b.by)}</div><p>${e(b.desc)}</p>
  ${other?`<a class="pair-hint" href="#pairs/${other.slug}">${e(L("Pair with "+relatedName(other,slug),"与"+relatedName(other,slug)+"对读"))} →</a>`:""}</article>`;
}
function shelfPage(shelf){
 const wisdom=shelf==="wisdom",title=titleOf(shelf),list=Object.keys(library.books).filter(id=>shelfFor(id)===shelf);
 const companions=Object.keys(library.books).filter(id=>shelfFor(id)==="companion");
 const teaser=library.pairs.find(p=>p.section===shelf);
 const introduction=wisdom?L("A crooked tree, a broken wall, a coat. Start with a story and follow the question it raises.","一棵歪树、一堵坏墙、一件外衣。从故事读起，看看它们留下了什么问题。"):L("Five books on work, exchange, social pressure and the ways people come together.","从劳动、交换和社会压力，到陌生人如何走到一起，五部经典带你看社会。");
 document.title=title+" · MiniGrowLab";
 readingRoom.innerHTML=`<a class="crumb" href="#classics">← ${L("All classics","全部经典")}</a>
  <div class="shelf-title"><div><p class="room-kicker">${L("The classics","经典书架")} &nbsp; / &nbsp; ${wisdom?"01":"02"}</p>
   <h1 id="roomTitle">${e(title)}</h1><p>${e(introduction)}</p></div>
   <div class="title-art">${wisdom?readingArt.mountain:readingArt.town}</div></div>
  <div class="shelf-grid">${list.map(bookCard).join("")}
   <a class="to-pairs" href="#pairs/${teaser.slug}"><span class="room-kicker">${L("East &amp; West","中西对读")}</span><h2>${L("Read two classics together","对读两部经典")} ↗</h2><p>${e(issueT(teaser))}</p></a></div>
  ${wisdom?`<section class="companions"><h2>${L("More ancient voices","更多古代经典")}</h2><div>
  ${companions.map(slug=>`<a href="#book/${slug}">${e((["analects","mencius","arrow","gita"].includes(slug)?"":bookData(slug).by+" · ")+bookData(slug).name)} ${tagArrow}</a>`).join("")}</div></section>`:""}`;
}
function bookPassage(id){
 const q=index.get(id),slug=owners.get(id),b=bookData(slug),a=sourceAudit(q,id),notes=q.book?q:sideNote(id);
 const theme=groupForQuote(q,id),caption=L(q.title||a?.locator||b.name,zhData.titles[id]||b.name);
 const ctx=notes&&L(notes.context,notes.zhContext),ask=notes&&L(notes.question,notes.zhQuestion);
 const lnk=paired(id);
 return `<article class="passage" data-passage="${e(id)}">
   <header class="passage-head"><h3>${e(caption)}</h3><a class="passage-topic" href="${themeURL(theme)}">${e(label(theme))}</a></header>
   ${quoteBody(q,id)}
   ${ctx?`<p class="passage-context">${e(ctx)}</p>`:""}
   ${ask?`<p class="passage-question">${e(ask)}</p>`:""}
   ${feedback(id)}
   ${lnk?`<div class="passage-tools"><a href="#pairs/${lnk.slug}">${L("Read together","中西对读")} ↗</a></div>`:""}
 </article>`;
}
function bookPage(slug){
 const b=bookData(slug),shelf=sideFor(slug),ids=contents.get(slug),related=pairsFor(slug);
 document.title=b.name+" · MiniGrowLab";
 readingRoom.innerHTML=`<div class="volume-head"><a class="return-link" href="#${shelf}">← ${e(titleOf(shelf))}</a>
  <h1 id="roomTitle">${e(b.name)}</h1>
  <p>${e(b.by)} · ${e(b.when)} · ${e(L("Originally in "+b.lang,"原作语言为"+b.lang))} · ${ids.length} ${L(ids.length===1?"passage":"passages","篇选段")}</p>
  ${["art-of-war","dao-de-jing"].includes(slug)?`<a class="reading-link" href="#collection/${slug}">${L("Explore the original chapters and commentary","阅读选章与解读")} ↗</a>`:""}</div>
  ${related.length?`<nav class="book-pairs" aria-label="${L("Related reading pairs","相关对读")}"><strong>${L("Read with","关联对读")}</strong>${related.map(p=>`<a href="#pairs/${p.slug}">${e(relatedName(p,slug))} · ${e(pairName(p))} ↗</a>`).join("")}</nav>`:""}
  <div class="passage-grid ${ids.length===1?"solo":""}">${ids.map(bookPassage).join("")}</div>`;
}
function renderReadingRoom(view,key) {
 if(view==="pairs")showReadingPair(key,{index,owners,title:bookTitle,sideNote});
 else if(view==="book"&&Object.hasOwn(library.books,key))bookPage(key);
 else shelfPage(view==="society"?"society":"wisdom");
}
