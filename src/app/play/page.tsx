'use client';

import dynamic from 'next/dynamic';

export default dynamic(() => import('../../Player'), {
  ssr: false,
  loading: () => (
    <div className="loading-screen">
      <img src="/images/gg-board-logo.png" alt="" />
      <p>กำลังเปิดคลับ…</p>
    </div>
  ),
});
