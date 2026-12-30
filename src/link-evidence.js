// Persist only winning evidence. The navigable URL and title already live on the link.
const scores={fallback:10,truncated:30,anchor:60,card:80,structured:90,manual:100,
  pattern:80,expanded:90,observed:60,preview:90,tab:60};
const sourceFor=score=>({10:'fallback',30:'truncated',60:'anchor',80:'card',90:'structured'})[score]||'anchor';
const kinds=new Set('link unknown repo file branch issue pull release profile channel playlist short video post reel community comment article document product'.split(' '));
function candidate(source,value){
  return {source,score:scores[source],...(value?{value}:{})};
}
const clean=(value,n)=>typeof value==='string'?value.replace(/\s+/g,' ').trim().slice(0,n):'';
export function observed(row){
  const result={url:candidate(row.unresolved?'fallback':row.short?'expanded':'observed'),
    title:candidate(sourceFor(row.titleScore))};
  if(row.imageScore)result.image=candidate(row.imageScore===90?'structured':'card');
  if(kinds.has(row.kind))result.kind=candidate(row.kindScore===90?'structured':row.kind==='link'||row.kind==='unknown'?'fallback':'pattern',row.kind);
  for(const [name,n] of [['author',120],['description',360]]){
    const value=clean(row[name],n);
    if(value)result[name]=candidate(sourceFor(row[name+'Score']),value);
  }
  return result;
}
export function combine(current={},incoming={}){
  const merged={...current};
  for(const name of ['title','url','kind','author','description','image']){
    const next=incoming[name];
    if(next&&(!merged[name]||next.score>merged[name].score))merged[name]=next;
  }
  return merged;
}
export function restoreEvidence(raw){
  if(!raw||typeof raw!=='object')return;
  const result={};
  for(const [name,limit] of Object.entries({title:0,url:0,kind:20,author:120,description:360,image:0})){
    const source=raw[name]?.source;
    if(typeof source!=='string'||!Object.hasOwn(scores,source))continue;
    const value=clean(raw[name].value,limit);
    if(limit&&!value||name==='kind'&&!kinds.has(value))continue;
    result[name]=candidate(source,value);
  }
  if(Object.keys(result).length)return result;
}
export function editTitle(link,manual){
  link.autoTitle=!manual;
  link.evidence={...link.evidence,title:candidate(manual?'manual':'fallback')};
}
export function improveTitle(link,value,source='preview'){
  const title=clean(value,1000);
  const score=link.evidence?.title?.score;
  if(!['tab','preview'].includes(source)||!title||link.autoTitle===false||(!score&&link.autoTitle!==true)||score>=scores[source])return false;
  if(/^(?:log in|sign in|iniciar sesión|more|read more|ver más|seguir|follow)$/i.test(title)||/(?:…|\.{3})$/.test(title)||
    title===link.url||title===new URL(link.url).hostname||/^\d{1,3}(?::\d{2}){1,2}$/.test(title))return false;
  link.title=title;
  link.evidence={...link.evidence,title:candidate(source)};
  delete link.autoTitle;
  return true;
}
