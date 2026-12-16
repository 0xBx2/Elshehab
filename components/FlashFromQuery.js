'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Flash from '@/components/Flash';

/** بيقرا ?ok= / ?err= من الرابط ويوريها toast، وبعدين بينضّف الرابط. */
export default function FlashFromQuery() {
  const params = useSearchParams();
  const ok = params?.get('ok') || '';
  const err = params?.get('err') || '';
  const [message, setMessage] = useState({ ok, err });

  useEffect(() => {
    setMessage({ ok, err });
    if (!ok && !err) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('ok');
    url.searchParams.delete('err');
    window.history.replaceState({}, '', url.pathname + (url.search ? url.search : '') + url.hash);
  }, [ok, err]);

  return <Flash ok={message.ok} err={message.err} />;
}
