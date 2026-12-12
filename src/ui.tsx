import { BrandImage } from './BrandImage';
import { useEffect,useId,useRef,useState,type ReactNode,type RefObject } from 'react';
import { Blocks,Bomb,Box,Brush,Check,ChevronLeft,ChevronRight,CircleDot,Club,Coins,Contrast,Diamond,Disc,Disc3,Dice5,Dices,Download,FileImage,Gamepad2,Gem,Grid3X3,Image,Layers2,Music,Rocket,Shield,Shell,Shirt,Spade,Sparkles,Spline,Swords,Trophy,Users,X } from 'lucide-react';
import { assetTypes,num } from './lib';

export function Logo({href='/',onClick}:{href?:string;onClick?:()=>void}={}){return <a className="brand" href={href} aria-label="G&G BOARD หน้าหลัก" onClick={onClick?e=>{e.preventDefault();onClick();}:undefined}><BrandImage className="brand-image" /></a>}
export function Coin({value,sign=false}:{value:number;sign?:boolean}){return <span className={`coin ${sign?(value>0?'positive':'negative'):''}`}><Coins size={15}/>{sign&&value>0?'+':''}{num(value)}</span>}
export function Badge({active,children}:{active?:boolean;children?:ReactNode}){return <span className={`badge ${active===undefined?'neutral':active?'green':'gray'}`}>{active!==undefined&&<span className="status-dot"/>}{children??(active?'เปิดใช้งาน':'ปิดใช้งาน')}</span>}
export function Switch({checked,onChange,label,disabled=false}:{checked:boolean;onChange:()=>void;label:string;disabled?:boolean}){return <button type="button" className="switch" role="switch" aria-checked={checked} aria-label={label} onClick={onChange} disabled={disabled}><span/></button>}
export function GameArt({color='mint',name='',coverUrl,large=false}:{gameId?:string;color?:string;name?:string;coverUrl?:string;large?:boolean}){
  const [failedUrl,setFailedUrl]=useState<string>();
  const imageUrl=coverUrl!==failedUrl?coverUrl:undefined;
  const isPoker=name.includes('Poker')||name.includes('โป๊กเกอร์')||name.includes('Hold');
  const className=`game-art ${color} ${isPoker?'is-poker':''} ${large?'large':''}`;
  if(imageUrl) return <div className={className}><img className="game-cover-image" src={imageUrl} alt="" loading="lazy" decoding="async" onError={()=>setFailedUrl(imageUrl)}/></div>;
  const Icon=name.includes('Pearl Reef')||name.includes('ยิงมุก')?Shell:name.includes('Gem Shift')||name.includes('สไลด์อัญมณี')?Gem:name.includes('Gem Burst')||name.includes('ยิงอัญมณี')?Gem:name.includes('Star Squadron')||name.includes('ฝูงบิน')?Rocket:name.includes('Sky Siege')||name.includes('พิทักษ์ฟ้า')?Shield:name.includes('15 Puzzle')||name.includes('เรียงเลข')?Grid3X3:name.includes('Tetris')||name.includes('เตตริส')||name.includes('Block Drop')?Blocks:name.includes('Bomber')||name.includes('วางระเบิด')?Bomb:name.includes('Air Hockey')||name.includes('ฮอกกี้')?Disc:name.includes('Snake Arena')||name.includes('งูยักษ์')?Spline:name.includes('Liar')||name.includes('ลูกเต๋าโกหก')?Dices:name.includes('Reversi')||name.includes('โอเทลโล')?Contrast:name.includes('Dice')||name.includes('Snakes')||name.includes('บันไดงู')?Dice5:name.includes('Color One')||name.includes('คัลเลอร์วัน')?Sparkles:isPoker?Spade:name.includes('Blackjack')||name.includes('แบล็กแจ็ก')?Diamond:name.includes('Domino')||name.includes('โดมิโน')?Layers2:name.includes('Arena')?Swords:name.includes('Chess')?Club:name.includes('Connect Four')||name.includes('เรียงสี่')?CircleDot:name.includes('หมากฮอส')?Disc3:Gamepad2;
  return <div className={className}><div className="board-pattern"/>{name==='2048'?<div className="merge-art" aria-hidden="true"><b>2</b><b>4</b><b>8</b><b>16</b></div>:<Icon aria-hidden="true" size={large?58:24} strokeWidth={1.5}/>}{large&&<span className="game-art-letter">{name.split(' ')[0]}</span>}</div>;
}
const types:Record<string,typeof Box>={drawing:Brush,model3d:Box,clothing:Shirt,image:FileImage,audio:Music,gif:Image};
export function AssetArt({type,color='mint'}:{type:string;color?:string}){const Icon=types[type]||Box;return <div className={`asset-art ${color}`}><Icon size={52} strokeWidth={1.3}/><span>{assetTypes[type]}</span></div>}
export function Avatar({name,index=0,avatarUrl,size='md',onOpen}:{name:string;index?:number;avatarUrl?:string|null;size?:'sm'|'md'|'lg';onOpen?:()=>void}){
  const [brokenUrl,setBrokenUrl]=useState<string|null>(null);
  const showImage=Boolean(avatarUrl&&brokenUrl!==avatarUrl);
  const initials=(name||'?').trim().split(/\s+/).map(s=>s[0]).slice(0,2).join('').toUpperCase()||'?';
  const sizeClass=size==='lg'?' avatar-lg':size==='sm'?' avatar-sm':'';
  const className=`avatar avatar-${index%5}${sizeClass}${showImage?' has-image':''}`;
  const content=showImage?<img className="avatar-img" src={avatarUrl!} alt="" onError={()=>setBrokenUrl(avatarUrl!)}/>:initials;
  return onOpen
    ? <button type="button" className={className} aria-label={`ดูโปรไฟล์ ${name}`} title={`ดูโปรไฟล์ ${name}`} onClick={onOpen}>{content}</button>
    : <span className={className} aria-hidden="true">{content}</span>;
}
export function Empty({title='ไม่พบรายการ',description='ลองเปลี่ยนคำค้นหาหรือตัวกรอง',children}:{title?:string;description?:string;children?:ReactNode}){return <div className="empty"><Gamepad2 size={36} strokeWidth={1.25}/><h3>{title}</h3><p>{description}</p>{children}</div>}
export function Dialog({title,description,onClose,children,wide=false,centered=true,initialFocus}:{title:string;description?:string;onClose:()=>void;children:ReactNode;wide?:boolean;centered?:boolean;initialFocus?:RefObject<HTMLElement|null>}){
  const ref=useRef<HTMLDialogElement>(null);
  const titleId=useId(),descriptionId=useId();
  useEffect(()=>{
    const element=ref.current!;
    const trigger=document.activeElement;
    element.showModal();
    initialFocus?.current?.focus({preventScroll:true});
    return()=>{
      element.close();
      if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus({preventScroll:true});
    };
  },[initialFocus]);
  void centered;
  return <dialog ref={ref} className={`centered-modal ${wide?'wide':''}`} onCancel={e=>{e.preventDefault();onClose()}} onClick={e=>{if(e.target===ref.current)onClose();}} aria-labelledby={titleId} aria-describedby={description?descriptionId:undefined}>
    <div className="drawer-body">
      <div className="drawer-head"><div><h2 id={titleId}>{title}</h2>{description&&<p id={descriptionId}>{description}</p>}</div><button className="icon-button" type="button" aria-label="ปิดหน้าต่าง" onClick={onClose}><X size={21}/></button></div>
      {children}
    </div>
  </dialog>;
}
export function Pager({count,page,onPage,size=8}:{count:number;page:number;onPage:(n:number)=>void;size?:number}){const pages=Math.max(1,Math.ceil(count/size));return <div className="pager"><span>{count?`${(page-1)*size+1}–${Math.min(page*size,count)} จาก ${count} รายการ`:'0 รายการ'}</span><div><button className="icon-button" aria-label="หน้าก่อนหน้า" disabled={page<=1} onClick={()=>onPage(page-1)}><ChevronLeft size={17}/></button><span>{page} / {pages}</span><button className="icon-button" aria-label="หน้าถัดไป" disabled={page>=pages} onClick={()=>onPage(page+1)}><ChevronRight size={17}/></button></div></div>}
export function Toast({message,error=false,onClose}:{message:string;error?:boolean;onClose:()=>void}){useEffect(()=>{const timer=setTimeout(onClose,5000);return()=>clearTimeout(timer)},[message,onClose]);return <div role={error?'alert':'status'} className={`toast ${error?'error':''}`}>{error?<X size={19}/>:<Check size={19}/>}<span>{message}</span><button className="icon-button" aria-label="ปิดข้อความ" onClick={onClose}><X size={16}/></button></div>}
export const Icons={Trophy,Users,Download};
