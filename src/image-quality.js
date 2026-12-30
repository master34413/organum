// Evaluate the resource name, not the site's name or arbitrary query values.
export function usableArtwork(src,avatar=false){
  let url;
  try{url=new URL(src);}catch{return false;}
  if(!/^https?:$/.test(url.protocol)||url.username||url.password)return false;
  const path=url.pathname;
  if(/(?:^|[\/_.-])(?:logos?|spacer|placeholder|tracking|pixel|favicon|sprite|transparent|blank|1x1|icons?)(?=[\/_.-]|\d|$)/i.test(path))return false;
  return avatar||!/(?:^|[\/_.-])(?:avatars?|profile[_-]?(?:photo|pic|image)|userpic)(?=[\/_.-]|\d|$)/i.test(path);
}
export function usefulSize(w,h,min=48){
  return Math.min(w,h)>=min&&Math.max(w,h)<=Math.min(w,h)*5&&w*h<=16000000;
}
