'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Play } from '@/components/icons';
import { answerLessonQuestion } from '@/lib/actions/lesson-interactive';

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
export default function ResumePlayer({
  src,
  resumeAt = 0,
  finished = false,
  noteHostId = '',
  chapters = [],
  questions = [],
}) {
  const videoRef = useRef(null);
  const decided = useRef(false);
  const [prompt, setPrompt] = useState(null);
  const [host, setHost] = useState(null);
  const [answered, setAnswered] = useState(() => new Set(questions.filter((q) => q.answered).map((q) => q.id)));
  const [active, setActive] = useState(null);
  const [result, setResult] = useState(null);
  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(0);

  /** سؤال مستني إجابة عند الوقت الحالي؟ */
  const due = (seconds) => questions.find((q) => !answered.has(q.id) && seconds >= q.atSeconds && seconds < q.atSeconds + 3);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    const onTime = () => {
      const seconds = video.currentTime || 0;
      setNow(seconds);
      if (active) return;
      const question = due(seconds);
      if (!question) return;
      video.pause();
      setActive(question);
      setResult(null);
    };
    video.addEventListener('timeupdate', onTime);
    return () => video.removeEventListener('timeupdate', onTime);
  }, [questions, answered, active]);

  const pick = async (index) => {
    if (!active || saving) return;
    setSaving(true);
    const response = await answerLessonQuestion(active.id, index);
    setSaving(false);
    if (response?.error) {
      setResult({ error: response.error });
      return;
    }
    setAnswered((current) => new Set(current).add(active.id));
    setResult({
      correct: response.correct,
      correctIndex: response.correctIndex,
      explanation: response.explanation,
      picked: index,
    });
  };

  const resume = () => {
    setActive(null);
    setResult(null);
    videoRef.current?.play?.().catch(() => {});
  };

  const seekTo = (seconds) => {
    const video = videoRef.current;
    if (!video) return;
    try {
      video.currentTime = Math.max(0, seconds);
    } catch {
      /* مش مشكلة */
    }
    video.play?.().catch(() => {});
  };

  const currentChapter = chapters.reduce((found, chapter) => (now + 0.5 >= chapter.startSeconds ? chapter : found), null);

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

      {active ? (
        <div className="video-quiz" role="dialog" aria-modal="true" aria-label="سؤال على الفيديو">
          <div className="video-quiz-card">
            <span className="small muted">سؤال عند {clock(active.atSeconds)}</span>
            <b>{active.text}</b>
            <div className="stack-8" style={{ marginTop: 8 }}>
              {active.options.map((option, index) => {
                const picked = result?.picked === index;
                const isRight = result && index === result.correctIndex;
                return (
                  <button
                    key={index}
                    type="button"
                    className={`video-quiz-opt${picked ? ' is-picked' : ''}${isRight ? ' is-right' : ''}${result && picked && !result.correct ? ' is-wrong' : ''}`}
                    onClick={() => pick(index)}
                    disabled={Boolean(result) || saving}
                  >
                    {option}
                  </button>
                );
              })}
            </div>
            {result?.error ? <p className="form-err">{result.error}</p> : null}
            {result && !result.error ? (
              <>
                <p className={result.correct ? 'form-ok' : 'form-err'} style={{ marginTop: 10 }}>
                  {result.correct ? 'إجابة صح' : 'الإجابة مش صح'}
                  {result.explanation ? ` — ${result.explanation}` : ''}
                </p>
                <button className="btn btn-primary btn-sm" type="button" onClick={resume}>كمّل الفيديو</button>
              </>
            ) : null}
          </div>
        </div>
      ) : null}

      {chapters.length ? (
        <div className="video-chapters">
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
            <b className="small">فصول الحصة</b>
            <span className="small muted">{chapters.length}</span>
          </div>
          <div className="stack-6">
            {chapters.map((chapter) => (
              <button
                key={chapter.id}
                type="button"
                className={`chapter-row${currentChapter && currentChapter.id === chapter.id ? ' is-on' : ''}`}
                onClick={() => seekTo(chapter.startSeconds)}
              >
                <span className="mono small">{clock(chapter.startSeconds)}</span>
                <span>{chapter.title}</span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
