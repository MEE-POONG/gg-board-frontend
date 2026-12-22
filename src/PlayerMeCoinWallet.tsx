import { useEffect, useId, useState, type ReactNode } from 'react';
import { ExternalLink } from 'lucide-react';
import { api } from './lib';

const walletUrl = 'https://me-coins.me-prompt-technology.com/wallet/me-coins';
const amountFormat = new Intl.NumberFormat('th-TH');
const previewCount = 2;

type MeCoinPackage = {code:string;name:string;coinCopper:string;bonusCopper:string;priceSatang:string};
type MeCoinCatalog = {
  catalogStatus:'ready'|'unavailable';
  packages:MeCoinPackage[];
};

function formatPrice(satang:bigint) {
  const baht=amountFormat.format(satang/100n);
  const fraction=String(satang%100n).padStart(2,'0');
  return `฿${baht}.${fraction}`;
}

export default function PlayerMeCoinWallet() {
  const [catalog,setCatalog] = useState<MeCoinCatalog|null>(null);
  const [catalogFailed,setCatalogFailed] = useState(false);
  const [showAll,setShowAll] = useState(false);
  const packageListId=useId();

  useEffect(()=>{
    let active=true;
    void api<MeCoinCatalog>('/player/me-coin')
      .then(result=>{if(active)setCatalog(result);})
      .catch(()=>{if(active)setCatalogFailed(true);});
    return ()=>{active=false;};
  },[]);

  let offers:ReactNode;
  if(catalogFailed||catalog?.catalogStatus==='unavailable'){
    offers=<p className="muted" role="status">โหลดแพ็กเกจไม่ได้ในขณะนี้ คุณยังดูรายการได้ในกระเป๋า Me Coin</p>;
  }else if(!catalog){
    offers=<>
        <p className="muted" role="status">กำลังโหลดแพ็กเกจ Me Coin…</p>
        <div className="me-coin-package-list" aria-hidden="true">
          <span className="me-coin-package-placeholder"/><span className="me-coin-package-placeholder"/>
        </div>
    </>;
  }else if(!catalog.packages.length){
    offers=<p className="muted" role="status">ยังไม่มีแพ็กเกจให้แสดง</p>;
  }else{
    const packages=showAll?catalog.packages:catalog.packages.slice(0,previewCount);
    offers=<>
      <ul id={packageListId} className="me-coin-package-list" aria-label="แพ็กเกจ Me Coin">
        {packages.map(pack=>{
          const bonus=BigInt(pack.bonusCopper);
          const total=BigInt(pack.coinCopper)+bonus;
          return <li key={pack.code} className="me-coin-package">
            <div><strong>{pack.name}</strong><small>{amountFormat.format(total)} Copper{bonus>0n&&` (รวมโบนัส ${amountFormat.format(bonus)} Copper)`}</small></div>
            <strong>{formatPrice(BigInt(pack.priceSatang))}</strong>
          </li>;
        })}
      </ul>
      {catalog.packages.length>previewCount&&<button type="button" className="button secondary" aria-expanded={showAll}
        aria-controls={packageListId} onClick={()=>setShowAll(value=>!value)}>{showAll?'แสดงน้อยลง':'ดูแพ็กเกจทั้งหมด'}</button>}
    </>;
  }

  return <section className="panel settings-panel" aria-labelledby="me-coin-wallet-title">
    <div className="panel-heading"><h2 id="me-coin-wallet-title">กระเป๋า Me Coin</h2></div>
    <div className="settings-content me-coin-wallet-content">
      <p>เปิดกระเป๋าทางการเพื่อดูยอด เลือกแพ็กเกจ และเติมเหรียญเข้าบัญชี Me Coin ของคุณ ส่วนเกมใช้ G&G Coin แยกต่างหาก</p>
      <a className="button primary" href={walletUrl} target="_blank" rel="noopener noreferrer">
        เปิดกระเป๋า Me Coin<ExternalLink size={16} aria-hidden="true"/>
      </a>
      {offers}
    </div>
  </section>;
}
