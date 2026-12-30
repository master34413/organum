import { connectionIndex } from './connection-index.js';
self.onmessage=({data})=>self.postMessage(connectionIndex(data));
