import { CARD_TOPICS, FLASHCARDS } from '@/lib/lab/flashcards';
import Flashcards from '@/components/lab/Flashcards';

export const metadata = {
  title: 'الكروت التعليمية — معمل الشهاب',
  description: 'مراجعة سريعة للرموز والتكافؤ واختبارات الغازات والألوان والقوانين قبل الامتحان.',
};

export default function FlashcardsPage() {
  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>الكروت التعليمية</h1>
          <p>
            راجع في دقايق: الرموز، التكافؤ، اختبارات الغازات، ألوان الرواسب، والقوانين. اضغط الكارت تشوف
            الإجابة، وعلّم على اللي عرفته.
          </p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap">
          <Flashcards cards={FLASHCARDS} topics={CARD_TOPICS} />
        </div>
      </section>
    </>
  );
}
