import { balanceEquation } from '@/lib/lab/balance';
import { REACTION_TYPES } from '@/lib/lab/reactions';
import { loadLabSection } from '@/lib/lab/content';
import ReactionsBrowser from '@/components/lab/ReactionsBrowser';

// المحتوى بقى من القاعدة، فالصفحة لازم تتقرا في كل طلب
export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'التفاعلات الكيميائية — معمل الشهاب',
  description: 'مكتبة تفاعلات المنهج موزونة بالخطوات: الشروط، والملاحظة اللي بتشوفها في المعمل.',
};

export default async function ReactionsPage() {
  const REACTIONS = await loadLabSection('reactions');
  // كل تفاعل بيتوازن هنا بمحرك الموازنة نفسه — مفيش معادلة مكتوبة بالإيد
  const reactions = REACTIONS.map((reaction) => {
    const result = balanceEquation(reaction.eq);
    const species = result.ok ? result.species : [];
    const leftCount = result.ok ? result.leftCount : 0;
    return {
      ...reaction,
      left: species.slice(0, leftCount),
      right: species.slice(leftCount),
      error: result.ok ? null : result.error,
    };
  }).filter((reaction) => !reaction.error);

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>التفاعلات الكيميائية</h1>
          <p>
            تفاعلات المنهج كاملة وموزونة، ومعاها الشرط اللي بيخليها تحصل والملاحظة اللي بتشوفها بعينك.
            كل معادلة هنا متوازنة بمحرك الموازنة نفسه، مش مكتوبة بالإيد.
          </p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap">
          <ReactionsBrowser reactions={reactions} types={REACTION_TYPES} />
        </div>
      </section>
    </>
  );
}
