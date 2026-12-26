import {htmlBookmarks} from './bookmark-reader.js';
self.onmessage=async ({data})=>{
  try{self.postMessage(htmlBookmarks(await data.text()));}
  catch{self.postMessage([]);}
};
