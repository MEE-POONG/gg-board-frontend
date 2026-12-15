import { useLogoSource } from './BrandImage';
import { createContext, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Socket } from 'socket.io-client';
import { Sparkles, Heart, Droplets, Flower2, Snowflake, Ghost, LampCeiling } from 'lucide-react';
import './festival.css';

const icons={newyear:Sparkles,lunar:LampCeiling,love:Heart,songkran:Droplets,spooky:Ghost,loy:Flower2,xmas:Snowflake};
type Status={logoActive?:keyof typeof icons|null;logo?:boolean;favicon?:boolean;active:keyof typeof icons|null;intensity:number;changeInMs:number|null};

export const FestivalContext = createContext<string | null>(null);
export function useFestival(socket:Socket|null,inGame:boolean){
  const [visible,setVisible]=useState(!document.hidden);
  const [current,setCurrent]=useState<Status|null>(null);
  useEffect(()=>{
    let timer:number|undefined;
    let request:AbortController|undefined;
    const refresh=async()=>{
      window.clearTimeout(timer);
      request?.abort();
      setVisible(!document.hidden);
      if(document.hidden) return;
      const controller=new AbortController();
      request=controller;
      let delay=60000;
      try{
        const response=await fetch('/api/public/festival',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])});
        if(!response.ok) throw new Error('Festival unavailable');
        const data:Status=await response.json();
        if(controller.signal.aborted) return;
        setCurrent(prev=>prev?.active===data.active&&prev.intensity===data.intensity&&prev.logoActive===data.logoActive&&prev.logo===data.logo&&prev.favicon===data.favicon?prev:data);
        // Relative server time also works for clients with incorrect clocks.
        if(data.changeInMs!==null) delay=Math.min(delay,Math.max(100,data.changeInMs+50));
      }catch{
        // Keep the last server setting during a transient disconnect.
      }finally{
        if(!controller.signal.aborted) timer=window.setTimeout(refresh,delay);
      }
    };
    void refresh();
    socket?.on('festival:update',refresh);
    socket?.on('connect',refresh);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('online',refresh);
    return ()=>{
      request?.abort();
      window.clearTimeout(timer);
      socket?.off('festival:update',refresh);
      socket?.off('connect',refresh);
      document.removeEventListener('visibilitychange',refresh);
      window.removeEventListener('online',refresh);
    };
  },[socket]);

  const active=current?.active ?? null;
  useEffect(()=>{
    const root=document.documentElement;
    if(active) root.dataset.festival=active;
    return ()=>{delete root.dataset.festival;};
  },[active]);
  const logo=useLogoSource(active,current?.logo,current?.favicon,current?.logoActive);
  if(!visible||!active||!current?.intensity) return {active,logo,effects:null};
  const Icon=icons[active];
  if(!Icon) return {active,logo,effects:null};
  const effects=createPortal(<div className={inGame?'festival-particles in-game':'festival-particles'} aria-hidden="true">
    {Array.from({length:Math.ceil(current.intensity/5)},(_,i)=>
      <Icon key={i} size={14+i%4*3} style={{left:`${(i*37+6)%97}%`,animationDelay:`-${(i*7.3)%13}s`,animationDuration:`${13+i%6}s`}}/>)}
  </div>,document.body);
  return {active,logo,effects};
}
