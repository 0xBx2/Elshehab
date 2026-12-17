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
    // مابنضفش ?ok/?err من الرابط: Next بيعيد تحميل الصفحة بعد replaceState،
    // فالرسالة كانت بتختفي في نفس اللحظة اللي المفروض تظهر فيها.
  }, [ok, err]);

  return <Flash ok={message.ok} err={message.err} />;
}
