'use client';

import { useEffect, useRef } from 'react';

/**
 * علامة مائية باسم الطالب ورقمه بتتحرك فوق الفيديو، مع تسجيل موضع الوقوف ووقت المشاهدة.
 * مش بتمنع النقر ولا السكرول (pointer-events: none) وبتقف حركتها مع prefers-reduced-motion.
 */
export default function VideoWatermark({ label, lessonId, enabled = true }) {
  const boxRef = useRef(null);

  useEffect(() => {
    if (!enabled) return undefined;
    const player = boxRef.current?.parentElement;
    const video = player?.querySelector('video');
    if (!video) return undefined;

    let lastSent = 0;
    const send = (force = false) => {
      const now = Date.now();
      if (!force && now - lastSent < 25000) return;
      lastSent = now;
      const position = Math.floor(video.currentTime || 0);
      const watched = Math.floor(video.played?.length ? video.played.end(video.played.length - 1) : position);
      const duration = Number.isFinite(video.duration) ? Math.floor(video.duration) : 0;
      const finished = Boolean(video.ended) || (duration > 0 && position >= duration - 3);
      fetch('/api/lesson/view', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ lessonId, position, watched, duration, finished }),
        keepalive: true,
      }).catch(() => {});
    };

    const onPause = () => send(true);
    const onEnded = () => send(true);
    const onSeeked = () => send(true);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEnded);
    video.addEventListener('seeked', onSeeked);
    const timer = setInterval(() => send(false), 25000);
    send(true);

    return () => {
      clearInterval(timer);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onEnded);
      video.removeEventListener('seeked', onSeeked);
      send(true);
    };
  }, [enabled, lessonId]);

  if (!enabled) return null;

  return (
    <div className="video-mark" ref={boxRef} aria-hidden="true">
      <span className="video-mark-text">{label}</span>
    </div>
  );
}
