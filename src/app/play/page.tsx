'use client';

import dynamic from 'next/dynamic';

export default dynamic(() => import('../../Player'), {
  ssr: false,
  loading: () => <div className="loading-screen">กำลังเปิดคลับ…</div>,
});
