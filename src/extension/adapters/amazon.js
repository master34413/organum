export const stores=['amazon.com','amazon.com.mx','amazon.es','amazon.ca','amazon.co.uk','amazon.de','amazon.fr','amazon.it','amazon.co.jp','amazon.com.br','amazon.in','amazon.com.au'];

export const boundary='[data-asin]:not([data-asin=""])';

export function classify(u){
  const m=u.pathname.match(/^\/(?:[^/]+\/dp|dp|gp\/product)\/([A-Z0-9]{10})(?:\/ref=[^/]*)?\/?$/);
  if(!m)return {kind:'link',key:u.href};
  const key=new URL(u);
  key.hostname=u.hostname.replace(/^www\./,'');
  key.pathname='/dp/'+m[1];
  // Preserve seller, variant, affiliate and other functional parameters.
  for(const k of ['ref','ref_','qid','sr','sprefix'])key.searchParams.delete(k);
  return {kind:'product',key:key.href};
}
