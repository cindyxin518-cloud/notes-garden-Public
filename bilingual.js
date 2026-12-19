let locale="en";
const CN=()=>locale==="zh";
const L=(en,zh)=>CN()?zh:en;
const get=sel=>document.querySelector(sel);
const paper=get("#browse"),e=escapeHtml;
const topicsZh={"Logic & Judgment":"逻辑与判断","Strategy & Power":"策略与权力","Self & Growth":"自我与成长","Relationships":"人际关系","Time & Loss":"时间与失去","Attention & Nature":"专注与自然","Reading & Creativity":"阅读与创造","Freedom & Justice":"自由与正义"};
const label=n=>L(n,topicsZh[n]||n);
const bookData=slug=>L(library.books[slug],zhData.books[slug]||library.books[slug]);
const sideFor=slug=>library.books[slug].shelf==="society"?"society":"wisdom";
const titleOf=s=>s==="society"?L("Economy & Society","经济与社会"):L("Ancient Wisdom","古代智慧");
const issueT=p=>L(p.title,p.zh);
const themeURL=n=>"#category/"+encodeURIComponent(n);
const entries=baseQuotes.map(q=>({q,id:q.id})).concat(getClassicNoteEntries().map(({note,id,slug})=>({q:note,id,slug})));
const index=new Map(entries.map(({id,q})=>[id,q]));
const contents=new Map(Object.keys(library.books).map(k=>[k,library.entries.filter(n=>n.book===k).map(n=>n.id).concat(library.books[k].archive)]));
const owners=new Map([...contents].flatMap(([slug,ids])=>ids.map(id=>[id,slug])));
const day=dailyQuoteData.updated_on,days=dailyQuoteData.batches.map(b=>b.date).reverse();
const issueNotes=when=>entries.filter(({id})=>id.startsWith("daily-"+when+"-"));
const countBooks=Object.keys(library.books).length;
const labelFor=row=>groupForQuote(row.q,row.id);
const questions=Object.values(library.labels);
const num=n=>String(n).padStart(2,'0');
const editions=datedPairs().concat(library.pairs.map(q=>({...q,...pairGuide.guide[q.slug]})));
const recent=editions[0];
const series=d=>new Date(d+"T12:00Z").toLocaleDateString(L("en-GB","zh-CN"),{weekday:"long",year:"numeric",month:"long",day:"numeric",timeZone:"UTC"});
const sectionHeader=(title,link,name)=>`<div class="section-line"><h2>${e(title)}</h2><a class="arrow" href="${link}">${e(name)} <span>→</span></a></div>`;
const tagArrow='<span aria-hidden="true">↗</span>';
const linkOut=(url,text)=>{
 const href=safeSourceUrl(url);
 return href?`<a href="${e(href)}" target="_blank" rel="noopener noreferrer">${e(text)}</a>`:e(text);
};
// Curated translations for archived editions, then fields validated on every new batch.
function creditZh(q,id) {
 const r=q.reference||{};
 return zhData.sources[id]||[r.authorZh||r.author||"",r.workZh||r.work||"",r.dateZh||r.date||""];
}
function sourceZh(q,id) {
 const a=sourceAudit(q,id), r=q.reference||{};
 const [author,work,date]=creditZh(q,id);
 const status=a?.status;
 const tag=({paraphrase:"改写自",editorial_translation:"英译自",quoted_in:"转引自",mixed:"部分出处"})[a?.textKind]||(q.fragment?"节选自":"出处");
 let body="";
 if(status==="unverified"){
   body=author?"原署 "+e(author)+" · 署名未核实":"摘录 · 出处未核实";
 }else{
   const url=a?.url||q.url||r.url;
   const cited=(a?.work||r.work||"");
   const workLink=linkOut(url,work);
   const detail=cited ? '<span title="'+e([a?.author||r.author,cited,a?.edition,a?.date||r.date].filter(Boolean).join(" · "))+'">'+workLink+'</span>' : workLink;
   const details=[e(author),detail,e(date)].filter(Boolean);
   if(status==="access_limited")details.push("原始资料访问受限");
   body=(status==="misattributed"?"":tag+" · ")+details.join(" · ");
 }
 return `<p class="quote-credit quote-source" ${status?'data-source-status="'+e(status)+'"':''}>${body}</p>`;
}
function fixedText(q,id){
 const english=sourceAudit(q,id)?.correctedEnglish||q.en;
 if(!english||!q.zh) {
   const value=english||q.zh||"";
   const lang=/[\u3400-\u9fff]/.test(value)?"zh-Hans":"en";
   return `<div class="fixed-reading" translate="no" data-quote-id="${e(id)}"><blockquote class="quote-text quote-en" lang="${lang}">${e(value)}</blockquote></div>`;
 }
 return `<div class="fixed-reading" translate="no" data-quote-id="${e(id)}"><blockquote class="quote-text quote-en" lang="en">${e(english)}</blockquote><p class="quote-text quote-zh" lang="zh-Hans">${e(q.zh)}</p></div>`;
}
function quoteBody(q,id,credit){
 const source=credit??(CN()?sourceZh(q,id):sourceNotes(q,"",id));
 return `<div class="quote-body">${fixedText(q,id)}${source}</div>`;
}
function quoteView(row, ID, home=false) {
 const {q,id}=row, name=labelFor(row),book=owners.get(id);
 const link=book? '<a class="more" href="#book/'+e(book)+'">'+L("Read in context","查看原书")+' '+tagArrow+'</a>' : '';
 return `<article class="ink-note ${home?"selected":""}" id="${e(ID)}">
   ${home?'':`<div class="note-top"><a href="${themeURL(name)}">${e(label(name))}</a>${link}</div>`}
   ${quoteBody(q,id,row.visitor?`<p class="quote-credit quote-source">${L("Reader contribution","读者来稿")}${q.source&&q.source!=="Visitor submission"?" · "+e(q.source):""}</p>`:undefined)}
   ${home?"":feedback(id)}
   ${home?'<div class="translate-line"><a class="arrow" href="#quotes">'+L("Read all 10 quotes","阅读今日 10 条金句")+' <span>→</span></a></div>':''}
 </article>`;
}
function topics(){
 return `<div class="topic-index">${questions.map(n=>`<a href="${themeURL(n)}">${e(label(n))}<small>${entries.filter(a=>labelFor(a)===n).length}</small></a>`).join("")}</div>`;
}
function shelfLink(k){
 const wisdom=k==="wisdom";
 return `<a href="#${k}"><div><h3>${e(titleOf(k))} ${tagArrow}</h3>
   <p>${wisdom?L("Zhuangzi, Han Feizi, Mozi and more","庄子、韩非、墨子等"):L("Marx, Smith, Durkheim and more","马克思、亚当·斯密、涂尔干等")}</p></div><div class="line-art">${wisdom?readingArt.mountain:readingArt.town}</div></a>`;
}
function home(){
 document.title="MiniGrowLab · "+L("Today’s reading","今日阅读");
 const initial=issueNotes(day)[0];
 paper.innerHTML=`<div class="day-head"><h1>${L("Today’s reading","今日阅读")}</h1><p>${series(day)}</p></div>
 <div class="features">
  <div class="quote-feature"><div class="feature-tag"><a href="#quotes">${L("Quotes","每日金句")}</a><span>01 &nbsp; / &nbsp; 10</span></div>
  ${quoteView(initial,"today-note",true)}</div>
  <a class="pair-feature" href="#pairs/${recent.slug}">
   <div class="feature-tag"><span>${L("East &amp; West","中西对读")}</span><span>${L("Paired reading","每日一组")}</span></div>
   <h2>${e(issueT(recent))}</h2><p>${e(L(recent.east.author+" & "+recent.west.author,recent.east.authorZh+" × "+recent.west.authorZh))}</p>
   <div class="feature-art">${compassArt}</div><span class="arrow">${L("Read side by side","开始对读")} <span>→</span></span></a>
 </div>
 <section class="books-at-home">${sectionHeader(L("Classics","经典书架"),"#classics",L("All "+countBooks+" works","全部 "+countBooks+" 部经典"))}<div class="shelf-links">${shelfLink("wisdom")+shelfLink("society")}</div></section>
 <section class="topics-at-home" id="themes">${sectionHeader(L("Quotes by theme","按话题读金句"),"#quotes/all",L("All "+entries.length+" quotes","全部 "+entries.length+" 条金句"))}${topics()}</section>`;
}
function showBooks(){
 document.title=L("Classics","经典书架")+" · MiniGrowLab";
 paper.innerHTML=`<div class="day-head"><h1>${L("Classics","经典书架")}</h1><p>${L(countBooks+" works on two shelves","两座书架，共 "+countBooks+" 部经典")}</p></div>
 <nav class="jump" aria-label="${L("Jump to shelf","跳转至书架")}"><a href="#wisdom">${e(titleOf("wisdom"))} ↗</a><a href="#society">${e(titleOf("society"))} ↗</a></nav>
 <div class="work-index">${["wisdom","society"].map(k=>`<div><div class="shelf-links">${shelfLink(k)}</div>
 ${Object.keys(library.books).filter(id=>sideFor(id)===k)
 .sort((a,b)=>Number(library.books[a].shelf==="companion")-Number(library.books[b].shelf==="companion"))
 .map(id=>`<a href="#book/${id}" class="work"><span>${e(bookData(id).name)}</span><small>${e(bookData(id).by)}</small></a>`).join("")}</div>`).join("")}</div>`;
}
function showQuotes(key,category){
 const all=key==="all",when=days.includes(key)?key:day;
 const rows=category?entries.filter(a=>labelFor(a)===category):all?entries:issueNotes(when);
 const title=category?label(category):all?L("All quotes","全部金句"):when===day?L("Today’s quotes","今日金句"):issueDate(when,CN());
 document.title=title+" · MiniGrowLab";
 const current=category?themeURL(category):all?"#quotes/all":when===day?"#quotes":"";
 paper.innerHTML=`<div class="day-head"><h1>${e(title)}</h1><div class="archive-line"><span>${rows.length} ${L("quotes","条金句")}</span>
 <select aria-label="${L("Quotes by date","按日期查看金句")}" id="day-chooser">${category||all?'<option disabled selected>'+L("By date","选择日期")+'</option>':""}${days.map(d=>`<option value="${d}" ${!all&&!category&&d===when?"selected":""}>${issueDate(d,CN())}</option>`).join("")}</select></div></div>
 <nav class="ranges" aria-label="${L("Quote filters","筛选金句")}">${[["#quotes",L("Latest 10","最新 10 条")],["#quotes/all",L("All quotes","全部金句")],...questions.map(n=>[themeURL(n),label(n)])].map(([h,name])=>`<a href="${h}" ${current===h?'aria-current="page"':''}>${e(name)}</a>`).join("")}</nav>
 <div class="note-list">${rows.map(a=>quoteView(a,'entry-'+a.id)).join("")}</div>`;
 get('#day-chooser').onchange=event=>{location.hash="#quotes/"+event.target.value};
}
function originalChapters(slug){
 const name=bookData(slug).name;
 document.title=name+" · MiniGrowLab";
 paper.innerHTML=`<a class="crumb" href="#book/${slug}">← ${e(name)}</a><div class="day-head"><h1>${e(name)}</h1></div>
 <div class="note-list">${getClassicNoteEntries(slug).map(({note,id})=>{
   const noteText=(k,i)=>typeof note[k]==="object"?note[k][locale]:L(note[k],zhData.war[id][i]);
   return `<article class="ink-note" id="entry-${id}">${quoteBody(note,id)}
    <details class="classic-passage" data-classic-note="${id}"><summary class="classic-passage-heading"><span class="classic-passage-title">${L("Background &amp; real-world application","背景与现实意义")}</span><span class="classic-passage-chevron" aria-hidden="true"></span></summary>
    <div class="classic-passage-content">${["background","reality"].map((k,i)=>`<section class="classic-passage-copy"><h4>${i?L("Modern reflection","现代启示"):L("Background","作品背景")}</h4><p>${e(noteText(k,i))}</p></section>`).join("")}</div></details>
    ${feedback(id)}
    </article>`;
 }).join("")}</div>`;
}

// Reader submissions remain separate from the numbered editorial archive.
function visitorRows() {
 return quotes.slice(baseQuotes.length).map(q=>({q,id:String(q.id),visitor:true}));
}
function feedback(id,comments=true) {
 const replies=comments&&Array.isArray(publicComments[id])?publicComments[id]:[];
 return `<div class="feedback" data-feedback-id="${e(id)}" data-comments="${comments}">
    ${comments?`<button type="button" class="refine" data-proofread="${e(id)}">${L("Leave a comment","留言")}</button>`:""}
    ${reactionButtonForId(id,"like",L("Like","喜欢"),likeIconPath)}
    ${replies.length?`<div class="comment-board"><span>${L("Public messages","公开留言")}</span>${replies.map(c=>`<p>${e(c.text)}</p>`).join("")}</div>`:""}
 </div>`;
}
function refreshFeedback(id) {
 document.querySelectorAll("[data-feedback-id]").forEach(node=>{
   if(id!==undefined && id!==node.dataset.feedbackId)return;
   const focused=node.contains(document.activeElement);
   const parent=node.parentNode;
   node.outerHTML=feedback(node.dataset.feedbackId,node.dataset.comments==="true");
   if(focused)parent.querySelector("[data-reaction]")?.focus({preventScroll:true});
 });
}
function refreshCommunity() {
 if(["#collection/visitor-added","#collection/most-popular"].includes(location.hash.split("/").slice(0,2).join("/")))navigate(true);
 else refreshFeedback();
 if(finder.open)search();
}
function showCommunity(key) {
 const popular=key==="most-popular";
 const titles=popular?L("Reader favorites","读者喜爱"):L("Visitor notes","读者来稿");
 document.title=titles+" · MiniGrowLab";
 const visitors=visitorRows().reverse();
 const rows=popular?[...entries,...visitors].filter(x=>getReactionCountById(x.id,"like")>0)
   .sort((a,b)=>getReactionCountById(b.id,"like")-getReactionCountById(a.id,"like")):visitors;
 paper.innerHTML=sectionHeader(titles,"#share-note",L("Contribute","投稿"))+
  (rows.length?`<div class="note-list">${rows.map(a=>quoteView(a,"entry-"+a.id)).join("")}</div>`:
  `<p>${popular?L("The first liked quote will appear here.","获得点赞的金句会出现在这里。"):L("Be the first to share a thought.","欢迎留下第一条分享。")}</p>`);
}
function translateCommunity(){
 const text=(sel,en,zh)=>get(sel).textContent=L(en,zh);
 const aria=(sel,en,zh)=>get(sel).setAttribute("aria-label",L(en,zh));
 const links=document.querySelectorAll(".community-links a");
 [L("Reader favorites","读者喜爱"),L("Visitor notes","读者来稿"),L("Contribute","投稿"),L("Featured film","短片")].forEach((value,i)=>links[i].textContent=value);
 aria(".community-links","Readers","读者园地");
 text("#founderEntry","Founder mode","站长入口");
 text("#film .eyebrow","Featured film","精选短片");
 text("#mapkai-film-title","Leave a Little Room","留一点空间");
 text(".mapkai-film-description","For a voice beside your own.","也让别人的声音被听见。");
 aria("#film video","Leave a Little Room","留一点空间");
 get(".mapkai-film-fallback").firstChild.textContent=L("Your browser cannot play this video. ","浏览器无法播放此视频。");
 text(".mapkai-film-fallback a","Open the video file","打开视频");
 aria("#share-note","Open contributions","开放投稿");
 text(".contribute-copy .eyebrow","Open contributions","开放投稿");
 text(".contribute-copy h2","Leave a thought in the garden.","在这里留下一点思考。");
 text(".contribute-copy p:last-child","Share a line, passage, or idea you want another visitor to discover.","分享一句话、一段文字或一个想法，让下一位读者遇见它。");
 const labels=[L("Share a note in your preferred language","用你喜欢的语言写下分享"),L("English translation (optional)","英文翻译（可选）"),L("Theme","话题"),L("Source (optional)","出处（可选）")];
 contributeForm.querySelectorAll("label>span").forEach((n,i)=>n.textContent=labels[i]);
 newText.placeholder=L("Share a line, passage, or thought you love","写下你喜欢的句子、段落或想法");
 newEnglish.placeholder=L("Optional English translation","可以附上英文翻译");
 newSource.placeholder=L("Please add the source, if any","如有出处，请在这里填写");
 const selected=newTheme.value;
 newTheme.replaceChildren(...questions.map(n=>new Option(label(n),n)));
 if(selected)newTheme.value=selected;
 text("#contributeForm button","Add note","提交");
 contributeStatus.textContent="";
 text("#proofreadForm .eyebrow","Public message board","公开留言板");
 text("#proofreadTitle","Leave a comment","留言");
 proofreadText.placeholder=L("Suggest a clearer wording, a translation, a source or a reflection.","分享你的思考，或对措辞、翻译与出处提出建议。");
 aria("#proofreadClose","Close comment form","关闭留言");
 text("#proofreadCancel","Cancel","取消");
 text("#proofreadForm button[type=submit]","Send","发送");
 text("#founderForm .eyebrow","Private access","私密访问");
 text("#founderTitle","Founder mode","站长入口");
 text(".founder-password-label>span:first-child","Password","密码");
 aria("#founderPasswordToggle","Show password","显示密码");
 aria("#founderClose","Close founder mode","关闭站长入口");
 text("#founderCancel","Cancel","取消");
 text("#founderForm button[type=submit]","Enter","进入");
 aria("#privateLabsEntry","Private labs","私密实验室");
 privateLabsEntry.title=L("Private labs","私密实验室");
 aria("#privateLabsClose","Close private labs","关闭私密实验室");
 text("#privateLabsModal .eyebrow","Owner access","仅限本人");
 text("#privateLabsTitle","Private labs","私密实验室");
 text(".private-labs-intro","Personal workspaces. Each lab requires its own access password.","个人工作区。每个实验室都需要单独验证密码。");
 const notes=[L("Marketing learning & analysis","市场营销学习与分析"),L("Digital transformation · models & cases","数字化转型 · 模型与案例"),L("Curated communication library","精选沟通视频库"),L("Running rhythm & cadence","跑步节奏与步频")];
 document.querySelectorAll(".private-labs-list a").forEach((n,i)=>{
   n.querySelector("small").textContent=notes[i];
   n.querySelector(".lock-mark").textContent=L("Locked","已锁定");
 });
}


const finder=get("#finder"), box=get("#query"),resultsEl=get("#results"),switcher=get("#language");
const navLabels=()=>[L("Quotes","金句"),L("Classics","经典书架"),L("East & West","中西对读")];
function chromeText(){
 const zh=CN();
 document.documentElement.lang=zh?"zh-Hans":"en";
 document.querySelectorAll(".reading-nav a").forEach((a,i)=>a.textContent=navLabels()[i]);
 get(".brand").setAttribute("aria-label",L("MiniGrowLab home","MiniGrowLab 首页"));
 get(".topbar").setAttribute("aria-label",L("Main navigation","主导航"));
 const searchTitle=L("Search the collection","搜索全部内容");
 get("#find span").textContent=L("Search","搜索");
 get("#find").setAttribute("aria-label",searchTitle);
 get("#findTitle").textContent=searchTitle;
 get("#closeFind").setAttribute("aria-label",L("Close search","关闭搜索"));
 box.placeholder=L("Search quotes, books and paired readings","搜索金句、经典书目和中西对读");
 box.setAttribute("aria-label",box.placeholder);
 const lightTitle=L("Switch theme","切换日间与夜间模式");
 get("#light").title=lightTitle;get("#light").setAttribute("aria-label",lightTitle);
 switcher.querySelector("span").textContent=L("中文","English");
 switcher.querySelector("span").lang=L("zh-Hans","en");
 switcher.title=L("Switch page to Chinese","切换至英文页面");
 switcher.setAttribute("aria-label",L("中文 · Switch page to Chinese","English · 切换至英文页面"));
 translateCommunity();
}
function navigate(changeLanguage=false){
 const [view,raw,focus,noteNumber,detail]=location.hash.slice(1).split("/");
 let key;try{key=decodeURIComponent(raw||"")}catch{key=""}
 const reading=["pairs","wisdom","society","book"].includes(view);
 const community=view==="collection"&&["visitor-added","most-popular"].includes(key);
 const auxiliary=view==="share-note"||view==="film";
 get("#share-note").hidden=view!=="share-note";
 get("#film").hidden=view!=="film";
 const section=community?"quotes":({category:"quotes",quotes:"quotes",classics:"classics",wisdom:"classics",society:"classics",book:"classics",collection:"classics",pairs:"pairs"})[view];
 document.querySelectorAll(".reading-nav a").forEach(a=>a.hash==="#"+section?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));
 paper.hidden=reading||auxiliary;readingRoom.hidden=!reading;
 readingRoom.lang=CN()?"zh-Hans":"en";
 readingRoom.replaceChildren();paper.replaceChildren();
 if(auxiliary)document.title=(view==="film"?get("#mapkai-film-title").textContent:L("Contribute","投稿"))+" · MiniGrowLab";
 else if(community)showCommunity(key);
 else if(reading)renderReadingRoom(view,key);
 else if(view==="classics")showBooks();
 else if(view==="collection"&&Object.hasOwn(classicCollections,key))originalChapters(key);
 else if(view==="category"){
   const theme=resolveGroup(key);
   showQuotes("all",theme===allCategory?null:theme);
 }
 else if(view==="quotes")showQuotes(key);
 else home();
 if(!changeLanguage)window.scrollTo({top:0,behavior:"instant"});
 if(view!=="film"&&!get("#film video").paused)get("#film video").pause();
 if(view==="themes"&&!changeLanguage)get("#themes")?.scrollIntoView({block:"start"});
 let id=focus;
 if(view==="category"&&/^quote-\d+$/.test(focus))id=quotes[Number(focus.slice(6))]?.id;
 if(view==="collection"&&Object.hasOwn(classicCollections,key)&&["background","reality"].includes(detail)){
   id=getClassicNote(key,focus,noteNumber)?.id;
   const panel=document.getElementById("entry-"+id)?.querySelector("details");
   if(panel)panel.open=true;
 }
 const target=id&&document.getElementById("entry-"+id);
 if(target){target.classList.add("found");if(!changeLanguage)target.scrollIntoView({block:"center",behavior:"instant"})}
}
const anchorSelector="main .features,main .books-at-home,main .topics-at-home,main .note-list>.ink-note,main .work,main .passage-grid>.passage,main .shelf-volume,main .pair-essay section,main .question-box,main .companions";
function togglePage(){
 const top=get(".hero").getBoundingClientRect().bottom+12;
 const sections=Array.from(document.querySelectorAll(anchorSelector));
 const focusCard=sections.findIndex(n=>n.classList.contains("found")&&n.getBoundingClientRect().top>=top&&n.getBoundingClientRect().top<innerHeight-60);
 const first=scrollY>45?(focusCard>=0?focusCard:sections.findIndex(n=>n.getBoundingClientRect().bottom>top+12)):-1;
 const offset=first>=0?sections[first].getBoundingClientRect().top:0;
 const open=Array.from(document.querySelectorAll('details[open]')).map(n=>n.dataset.classicNote);
 locale=CN()?"en":"zh";
 chromeText();
 navigate(true);
 document.querySelectorAll("details[data-classic-note]").forEach(n=>{n.open=open.includes(n.dataset.classicNote)});
 const section=document.querySelectorAll(anchorSelector)[first];
 if(section)window.scrollBy({top:section.getBoundingClientRect().top-offset,behavior:"instant"});
 else if(scrollY<=45)window.scrollTo({top:0,behavior:"instant"});
 switcher.focus({preventScroll:true});
}
const searchIndex=[
 ...editions.map(p=>({href:"#pairs/"+p.slug,k:2,name:p.title,cn:p.zh,terms:[p.name,p.nameZh,p.date,p.east?.work,p.west?.work,p.east?.workZh,p.west?.workZh,p.east?.author,p.west?.author,p.east?.authorZh,p.west?.authorZh,p.east?.en,p.east?.zh,p.west?.en,p.west?.zh,...(p.ids||[]).flatMap(id=>[...pairGuide.credits[id],library.books[owners.get(id)].name,index.get(id).en,index.get(id).zh])]})),
 ...Object.entries(library.books).map(([id,b])=>({href:"#book/"+id,k:1,name:b.name,cn:zhData.books[id].name,terms:[b.by,b.cn,b.desc,zhData.books[id].by,zhData.books[id].desc]})),
 ...entries.map(({q,id})=>({href:"#quotes/all/"+id,k:0,name:sourceAudit(q,id)?.correctedEnglish||q.en,cn:q.zh,terms:[q.source,library.books[q.book]?.cn,library.books[q.book]?.by,library.books[q.book]?.name,q.reference?.author,q.reference?.work,sourceAudit(q,id)?.author,sourceAudit(q,id)?.work,q.category,labelFor({q,id}),topicsZh[labelFor({q,id})],q.locator,q.reference?.locator,...creditZh(q,id)]}))
];
function search(){
 const term=normalize(box.value);
 const readers=visitorRows().map(({q,id})=>({href:"#collection/visitor-added/"+encodeURIComponent(id),k:0,name:q.en||q.zh,cn:q.en?q.zh:"",terms:[q.source,q.category]}));
 const hits=term?searchIndex.concat(readers).filter(row=>normalize([row.name,row.cn,...row.terms].join(" ")).includes(term)):searchIndex.slice(0,5);
 resultsEl.innerHTML=(term?"":'<p class="find-hint">'+L("Try a reading","从一组对读开始")+'</p>')+(hits.map(a=>`<a href="${e(a.href)}"><small>${e(navLabels()[a.k])}</small>${a.k===0?`<span class="result-en" lang="en" translate="no">${e(a.name)}</span><span class="result-zh" lang="zh-Hans" translate="no">${e(a.cn)}</span>`:`<span>${e(L(a.name,a.cn))}</span>`}</a>`).join("")||"<p>"+L("No matches. Try an author, a title or a line.","没有找到结果。试试作者、书名或一句原文。")+"</p>");
 resultsEl.scrollTop=0;
}
get('#find').onclick=()=>{box.value="";search();finder.showModal();box.focus()};
get('#closeFind').onclick=()=>finder.close();
box.oninput=search;
get('#light').onclick=()=>{document.body.dataset.theme=document.body.dataset.theme==="evening"?"":"evening"};
switcher.onclick=togglePage;
document.addEventListener("click",event=>{
 const hit=event.target.closest("#results a");
 if(hit){finder.close();if(location.hash===hit.hash)navigate()}
});
window.addEventListener("hashchange",()=>navigate());
chromeText();
navigate();
loadPublicState();
