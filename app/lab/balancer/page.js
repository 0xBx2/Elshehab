import Balancer from '@/components/lab/Balancer';

export const metadata = {
  title: 'موازنة المعادلات — معمل الشهاب',
  description: 'اكتب معادلة كيميائية والموقع يوازنها ويوريك عدد كل عنصر على الطرفين، أو يقولك ليه مش ممكن تتوازن.',
};

export default function BalancerPage() {
  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">معمل الشهاب</span>
          <h1>موازنة المعادلات</h1>
          <p>اكتب المعادلة والموقع يحسب المعاملات بنفسه — حساب حقيقي مش تخمين، ويوريك عدد كل عنصر على الطرفين.</p>
        </div>
      </div>

      <section className="section section-tight">
        <div className="wrap" style={{ maxWidth: 760 }}>
          <Balancer />
        </div>
      </section>
    </>
  );
}
