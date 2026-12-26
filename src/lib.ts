export class ApiError extends Error {
  constructor(readonly status:number,message:string,readonly topupUnavailableReason?:unknown){super(message);}
}
export async function api<T = unknown>(url:string,body?:unknown,method=body?'POST':'GET'):Promise<T> {
  const response=await fetch(`/api${url}`,{method,credentials:'same-origin',headers:body instanceof FormData?undefined:body?{'Content-Type':'application/json'}:undefined,body:body instanceof FormData?body:body?JSON.stringify(body):undefined});
  const data=await response.json().catch(()=>{
    const message=response.status>=500
      ? 'ระบบหลังบ้านขัดข้องชั่วคราว กรุณาลองใหม่'
      : 'ระบบตอบกลับข้อมูลไม่ถูกต้อง กรุณาลองใหม่';
    throw new ApiError(response.status,message);
  });
  if(!response.ok) throw new ApiError(response.status, data?.error || 'ดำเนินการไม่สำเร็จ กรุณาลองใหม่', data?.topupUnavailableReason);
  return data;
}
export const num=(n:number)=>new Intl.NumberFormat('en-US').format(n);
export const date=(value:string)=>new Intl.DateTimeFormat('th-TH',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Bangkok'}).format(new Date(value));
export const key=()=>{
  if(typeof crypto.randomUUID==='function')return crypto.randomUUID();
  // LAN HTTP pages do not expose randomUUID; getRandomValues works there.
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
};
export const assetTypes:Record<string,string>={drawing:'ภาพวาด',model3d:'โมเดล 3D',clothing:'เสื้อผ้าดิจิทัล',image:'ไฟล์ภาพ',audio:'ไฟล์เสียง',gif:'ภาพ GIF'};
export function buildRoomLink(roomId: string, action: 'join' | 'watch'): string {
  const param = action === 'watch' ? 'watch' : 'join';
  return `${location.origin}/play?${param}=${encodeURIComponent(roomId)}`;
}
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* Fallback below for non-HTTPS origins. */
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}
export function exportCSV(rows:Record<string,unknown>[],filename:string) {
  if(!rows.length)return;
  const columns=Object.keys(rows[0]);
  const escape=(v:unknown)=>`"${String(v??'').replace(/^[=+@-]/,"'$&").replaceAll('"','""')}"`;
  const csv='\uFEFF'+[columns.map(escape).join(','),...rows.map(r=>columns.map(c=>escape(r[c])).join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
