export function classify(u,parts){
  const [first,second,third]=parts;
  let kind='link',key=u.href;
  const reserved=['orgs','settings','search','login','signup','features','marketplace','topics','explore','collections','notifications','pulls','issues','sponsors','about','enterprise','pricing','trending','users','new','security','organizations'];
  if(first&&!reserved.includes(first)){
    if(!second)kind='profile';
    else if(!third)kind='repo';
    else if(third==='blob')kind='file';
    else if(third==='issues'&&/^\d+$/.test(parts[3]))kind='issue';
    else if(third==='tree')kind='branch';
    else if(third==='pull'&&/^\d+$/.test(parts[3]))kind='pull';
    else if(third==='releases')kind='release';
  }
  return {kind,key};
}

export function describe(a,row,info){
  if(!['repo','file','issue','pull','branch','release'].includes(info.kind))return;
  const parts=new URL(row.url).pathname.split('/').filter(Boolean);
  const label=parts.slice(0,2).join('/');
  row.title=info.kind==='repo'?label:['pull','issue'].includes(info.kind)?label+' #'+parts[3]:(info.kind==='branch'?parts.slice(3).join('/'):parts.at(-1))+' · '+label;
}
