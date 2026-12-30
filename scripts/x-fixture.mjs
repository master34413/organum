// Visible names from the report. IDs, destinations, markup and short codes are synthetic.
export const names=['Claude SEO','GEO-SEO Claude','Open SEO Skills','SEO Skills','Global SEO/GEO Skills',
  'GEO Optimizer Skill','CrawlSEO','Search Console MCP','DataForSEO MCP'];
export const address='https://x.com/example/status/123456';
export const article='<article><a href="/example/status/123456"><time>Today</time></a>'+
  '<div data-testid="tweetText">Resources<br>'+names.map((name,i)=>{
    const extra=i===3?' by <a href="/somebody">@somebody</a>':'';
    const dest='https://github.com/synthetic/repo-'+i;
    const attr=['title="'+dest+'"','data-expanded-url="'+dest+'"','title="'+dest+'…"','title="https://user:pass@github.com/a/b"',
      'title="javascript:void(0)"','title="https://github.com/other..."','title="'+dest+'" data-expanded-url="https://wrong.example/"','','title="'+dest+'"'][i];
    return '<span>'+(i+1)+'. '+name+extra+' (description) </span><a href="https://t.co/test'+i+'" '+attr+'>github.com/synthetic/re…</a>';
  }).join('<br>')+'</div></article>';
export const fixture='<nav><a href="/home">Home</a></nav>'+
  '<article><a href="/other/status/345"><time>Reply</time></a><a href="https://github.com/synthetic/repo-1">other</a></article>'+
  article+'<aside><a href="https://elsewhere.example/">Other</a></aside>';
