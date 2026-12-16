import { Check, Clipboard, Clock, FileText, Play, Target, WhatsApp } from '@/components/icons';
import { fmtPhone, num } from '@/lib/format';

export function Stats({ stats }) {
  const cells = [
    { value: stats.courses, label: 'كورس منشور' },
    { value: stats.lessons, label: 'درس بالفيديو' },
    { value: stats.exams, label: 'امتحان جاهز' },
    { value: stats.students, label: 'طالب مسجل' },
  ];

  return (
    <section className="stat-band" aria-label="أرقام المنصة">
      <div className="wrap stat-band-grid">
        {cells.map((cell, index) => (
          <div className="stat-cell" key={cell.label}>
            <span className="stat-z" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
            <div className="stat-num">
              {num(cell.value)}
              <em>.</em>
            </div>
            <div className="stat-label">{cell.label}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function HowItWorks({ settings, waLink }) {
  return (
    <section className="section" id="subscribe">
      <div className="wrap">
        <div className="section-head">
          <div>
            <span className="eyebrow">الاشتراك</span>
            <h2 className="section-title">إزاي تشترك في 3 خطوات</h2>
            <p className="section-sub">
              مفيش دفع أونلاين ولا كروت. بتحوّل المبلغ، بتستلم كود، وبتفعّله في حسابك — والكورس بيفتح على طول.
            </p>
          </div>
        </div>

        <div className="steps">
          <div className="step">
            <div className="step-n">STEP 01</div>
            <h3>حوّل قيمة الكورس</h3>
            <p>فودافون كاش أو إنستاباي على رقم الأستاذ، واحتفظ بصورة التحويل.</p>
            <div className="pay-chips">
              {settings.vodafoneCash ? (
                <span className="pay-chip vodafone">
                  <span className="mark-dot" />
                  فودافون كاش · {fmtPhone(settings.vodafoneCash)}
                </span>
              ) : (
                <span className="pay-chip vodafone">
                  <span className="mark-dot" />
                  فودافون كاش
                </span>
              )}
              {settings.instapay ? (
                <span className="pay-chip instapay">
                  <span className="mark-dot" />
                  إنستاباي · {settings.instapay}
                </span>
              ) : (
                <span className="pay-chip instapay">
                  <span className="mark-dot" />
                  إنستاباي
                </span>
              )}
            </div>
          </div>

          <div className="step">
            <div className="step-n">STEP 02</div>
            <h3>ابعت الإيصال على واتساب</h3>
            <p>ابعت صورة التحويل واسم الكورس، والأستاذ بيبعتلك كود اشتراك خاص بيك.</p>
            {waLink ? (
              <a className="btn btn-ghost btn-sm" href={waLink} target="_blank" rel="noopener noreferrer" style={{ marginTop: 16 }}>
                <WhatsApp width={16} height={16} />
                كلّم الأستاذ
              </a>
            ) : null}
          </div>

          <div className="step">
            <div className="step-n">STEP 03</div>
            <h3>فعّل الكود وابدأ</h3>
            <p>افتح صفحة تفعيل الكود، اكتبه، والكورس بيتفتح في حسابك بكل دروسه وامتحاناته.</p>
            <a className="btn btn-dark btn-sm" href="/redeem" style={{ marginTop: 16 }}>
              تفعيل كود
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ExamShowcase() {
  return (
    <section className="section section-tight band chem-bg">
      <div className="wrap about-grid">
        <div>
          <span className="eyebrow">الامتحانات</span>
          <h2 className="section-title">امتحانات بتصحح نفسها وتوريك غلطك</h2>
          <p className="section-sub">
            بعد كل جزء بتدخل امتحان مؤقت. المنصة بتحسب الدرجة على طول، بتوريك الإجابة الصح، وبتشرحلك ليه —
            عشان تعرف مستواك الحقيقي قبل الامتحان الكبير.
          </p>

          <div className="cred-list">
            <div className="cred">
              <Target /> أسئلة اختيار من متعدد بدرجات، والنتيجة بتظهر فور التسليم.
            </div>
            <div className="cred">
              <Clock /> مؤقت للامتحان، والتسليم بيتم أوتوماتيك لما الوقت يخلص.
            </div>
            <div className="cred">
              <Clipboard /> كل محاولاتك محفوظة، وتقدر تشوف أفضل درجة وصلتلها.
            </div>
          </div>
        </div>

        <div className="card card-pad">
          <div className="spread" style={{ marginBottom: 18 }}>
            <div>
              <div className="mono small muted">نتيجة الامتحان</div>
              <h3 style={{ fontSize: 17 }}>كيمياء عضوية — امتحان 03</h3>
            </div>
            <span className="chip chip-teal">
              <Check /> ناجح
            </span>
          </div>

          <div className="row" style={{ gap: 22 }}>
            <div className="score-ring pass" style={{ '--p': 86 }}>
              <div className="score-ring-inner">
                <b>86%</b>
                <span>الدرجة</span>
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <div className="fact">
                <span>الأسئلة</span>
                <b>15 سؤال</b>
              </div>
              <div className="fact">
                <span>الوقت المستغرق</span>
                <b>18 دقيقة</b>
              </div>
              <div className="fact">
                <span>الإجابات الصح</span>
                <b>13 من 15</b>
              </div>
            </div>
          </div>

          <div className="alert alert-info" style={{ marginTop: 18 }}>
            <strong>سؤال 07:</strong> الإجابة الصح كانت «الألكانات» — لأن الرابطة الأحادية هي اللي بتخلي المركب
            مشبع بالهيدروجين.
          </div>
        </div>
      </div>
    </section>
  );
}

export function FeatureGrid() {
  const items = [
    {
      icon: <Play />,
      title: 'شرح فيديو درس ورا درس',
      text: 'كل درس فيديو مرتب بترتيب المنهج، مع ملخص مكتوب تحت الفيديو.',
    },
    {
      icon: <FileText />,
      title: 'مذكرات PDF لكل درس',
      text: 'مذكرة قابلة للتحميل مع كل درس — تلخص الشرح وترتب المعادلات.',
      tone: 'teal',
    },
    {
      icon: <Target />,
      title: 'متابعة تقدمك',
      text: 'المنصة بتعلّم الدرس اللي خلصته، وتوريك باقي كام في الكورس.',
      tone: 'ink',
    },
  ];

  return (
    <section className="section">
      <div className="wrap">
        <div className="section-head">
          <div>
            <span className="eyebrow">داخل المنصة</span>
            <h2 className="section-title">كل اللي محتاجه في مكان واحد</h2>
          </div>
          <a className="link-arrow" href="/courses">
            كل الكورسات
            <Play width={14} height={14} />
          </a>
        </div>

        <div className="feature-grid">
          {items.map((item) => (
            <div className="feature" key={item.title}>
              <div className={`feature-ico ${item.tone || ''}`}>{item.icon}</div>
              <h3>{item.title}</h3>
              <p>{item.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
