export const stores=['mx.pinterest.com','es.pinterest.com','uk.pinterest.com','br.pinterest.com','pinterest.com','pinterest.es','pinterest.com.mx','pinterest.co.uk','pinterest.ca','pinterest.de','pinterest.fr','pinterest.it','pinterest.com.au','pinterest.com.br'];

export const boundary='[data-test-id="pinWrapper"],[data-grid-item]';

export function classify(u){
  const pin=u.pathname.match(/^\/pin\/(\d+)\/?$/);
  if(pin)return {kind:'post',key:'pinterest:pin:'+pin[1]+u.search+u.hash};
  const user=u.pathname.match(/^\/([a-z0-9_]{3,30})\/?$/i);
  if(user&&!/^(pin|today|search|ideas|explore|settings|login|business|notifications|shopping|home|videos|following|discover|boards|create|help|about)$/i.test(user[1]))
    return {kind:'profile',key:u.href};
  return {kind:'link',key:u.href};
}
