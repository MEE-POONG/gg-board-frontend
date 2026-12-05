export type Theme='light'|'dark';
const storageKey='gg-board-theme';
const system=window.matchMedia('(prefers-color-scheme: dark)');
const validTheme=(value:string|null):Theme|null=>value==='light'||value==='dark'?value:null;
let preference:Theme|null=null;
try{preference=validTheme(localStorage.getItem(storageKey));}catch{/* Keep themes usable when storage is blocked. */}
let theme:Theme=preference||(system.matches?'dark':'light');
const listeners=new Set<()=>void>();

function applyTheme(){
  document.documentElement.dataset.theme=theme;
  document.documentElement.style.colorScheme=theme;
  const meta=document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if(meta)meta.content=theme==='dark'?'#12121c':'#f7f7fc';
}
function update(){
  theme=preference||(system.matches?'dark':'light');
  applyTheme();listeners.forEach(listener=>listener());
}
function systemChanged(){if(!preference)update();}
function storageChanged(event:StorageEvent){
  if(event.key!==storageKey&&event.key!==null)return;
  preference=validTheme(event.newValue);update();
}
applyTheme();
export function getTheme(){return theme;}
let transitionTimer:number|null=null;
function triggerThemeTransition(){
  const cl=document.documentElement.classList;
  if(!cl)return;
  cl.add('theme-transitioning');
  if(transitionTimer!==null)clearTimeout(transitionTimer);
  transitionTimer=window.setTimeout(()=>{cl.remove('theme-transitioning');transitionTimer=null;},380);
}
export function setTheme(next:Theme){
  preference=next;
  try{localStorage.setItem(storageKey,next);}catch{/* The selection still applies for this visit. */}
  triggerThemeTransition();
  update();
}
export function subscribeTheme(listener:()=>void){
  if(!listeners.size){system.addEventListener('change',systemChanged);window.addEventListener('storage',storageChanged);update();}
  listeners.add(listener);
  return()=>{
    listeners.delete(listener);
    if(!listeners.size){system.removeEventListener('change',systemChanged);window.removeEventListener('storage',storageChanged);}
  };
}
