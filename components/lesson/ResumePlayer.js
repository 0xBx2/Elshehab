'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Play } from '@/components/icons';

const NEAR_START = 12; // ثواني: أقرب من كده يعتبر من الأول
const NEAR_END = 15; // ثواني: أقرب من كده يعتبر خلّص

function clock(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

/**
 * مشغل الفيديو مع استكمال من مكان الوقوف.
 * بيسأل الطالب قبل ما يكمل: يكمل من المكان اللي وقف عنده ولا من الأول.
 */
export default function ResumePlayer({ src, resumeAt = 0, finished = false, noteHostId = '' }) {
  const videoRef = useRef(null);
  const decided = useRef(false);
  const [prompt, setPrompt] = useState(null);
  const [host, setHost] = useState(null);

  useEffect(() => {
    if (!noteHostId) return undefined;
    setHost(document.getElementById(noteHostId));
    return undefined;
  }, [noteHostId]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    const decide = () => {
      if (decided.current) return;
      decided.current = true;
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const saved = Math.max(0, Number(resumeAt) || 0);
      if (finished || (duration && saved >= duration - NEAR_END)) {
        setPrompt({ mode: 'done' });
        return;
      }
      if (saved < NEAR_START) return;
      const at = duration ? Math.min(saved, Math.max(0, duration - 1)) : saved;
      try {
        video.currentTime = at;
      } catch {
        /* المتصفح لسه مش جاهز — بنكمل عادي من الأول */
      }
      setPrompt({ mode: 'resume', at });
    };

    if (video.readyState >= 1) decide();
    else video.addEventListener('loadedmetadata', decide);
    return () => video.removeEventListener('loadedmetadata', decide);
  }, [resumeAt, finished]);

  const startOver = () => {
    const video = videoRef.current;
    setPrompt(null);
    if (!video) return;
    try {
      video.currentTime = 0;
    } catch {
      /* مش مشكلة */
    }
    video.play?.().catch(() => {});
  };

  const continueFrom = () => {
    const video = videoRef.current;
    setPrompt(null);
    if (!video) return;
    video.play?.().catch(() => {});
  };

  const note = prompt ? (
        <div className="resume-note" role="status">
          <div className="resume-note-text">
            {prompt.mode === 'done' ? (
              <>
                <b>إنت خلّصت الحصة دي قبل كده</b>
                <span>تحب تسمعها تاني من الأول؟</span>
              </>
            ) : (
              <>
                <b>وقفت عند {clock(prompt.at)}</b>
                <span>نكمّل من نفس المكان ولا من الأول؟</span>
              </>
            )}
          </div>
          <div className="resume-note-actions">
            {prompt.mode === 'resume' ? (
              <button className="btn btn-primary btn-sm" type="button" onClick={continueFrom}>
                <Play width={14} height={14} />
                كمّل من {clock(prompt.at)}
              </button>
            ) : null}
            <button className="btn btn-ghost btn-sm" type="button" onClick={startOver}>
              {prompt.mode === 'done' ? 'من الأول' : 'ابدأ من الأول'}
            </button>
          </div>
        </div>
  ) : null;

  return (
    <div className="resume-player">
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video ref={videoRef} controls controlsList="nodownload" preload="metadata" src={src} />
      {note && host ? createPortal(note, host) : note}
    </div>
  );
}
