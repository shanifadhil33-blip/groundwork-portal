'use client';
import { useEffect,useRef } from 'react';
type Layer={close:()=>void|boolean};
const layers:Layer[]=[];
const marker='groundworkPhoneLayer';
let sentinelUrl='';
let listening=false,leaving=false,cleanup:ReturnType<typeof setTimeout>|undefined;
// Work that must wait until a closed sheet has taken its own history entry back (a navigation started
// before that would be undone by it).
let waiting:(()=>void)[]=[];
function flush(){const run=waiting;waiting=[];for(const fn of run)fn();}
/** Run fn once the sheets that are closing have removed their Back button entry; at once when there is none. */
export function afterPhoneLayersClose(fn:()=>void){waiting.push(fn);setTimeout(()=>{if(!leaving&&!layers.length)flush();},120);}
function back(event:PopStateEvent){
 if(leaving){leaving=false;event.stopImmediatePropagation();flush();return;}
 const layer=layers.at(-1);if(!layer)return;
 event.stopImmediatePropagation();
 if(layer.close()!==false)layers.pop();
 if(layers.length)history.pushState({...history.state,[marker]:true},'',location.href);
}
export function usePhoneLayer(open:boolean,onClose:()=>void|boolean){
 const close=useRef(onClose);close.current=onClose;
 useEffect(()=>{
  if(!open||typeof matchMedia!=='function'||!matchMedia('(pointer: coarse)').matches)return;
  if(cleanup)clearTimeout(cleanup);
  if(!listening){window.addEventListener('popstate',back,true);listening=true;}
  const layer:Layer={close:()=>close.current()};layers.push(layer);
  if(!history.state?.[marker]){sentinelUrl=location.href;history.pushState({...history.state,[marker]:true},'',location.href);}
  return()=>{const index=layers.indexOf(layer);if(index>=0)layers.splice(index,1);cleanup=setTimeout(()=>{if(layers.length)return;if(history.state?.[marker]&&location.href===sentinelUrl){leaving=true;history.back();}else flush();},0);};
 },[open]);
}
