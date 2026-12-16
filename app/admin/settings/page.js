import { getSettings } from '@/lib/settings';
import { settingsSave } from '@/lib/actions/admin-people';
import Flash from '@/components/Flash';
import { Save } from '@/components/icons';
import { isMailConfigured, mailConfig } from '@/lib/mailer';
import { isWhatsAppOtpReady, whatsAppOtpStatus } from '@/lib/otp/provider';

export const dynamic = 'force-dynamic';

export default async function AdminSettingsPage({ searchParams }) {
  const params = await searchParams;
  const settings = await getSettings();
  const mailReady = isMailConfigured();
  const otpReady = isWhatsAppOtpReady();
  const otpStatus = whatsAppOtpStatus();
  const mail = mailConfig();

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>الإعدادات</h1>
          <p>نصوص الموقع وأرقام التواصل. أي تعديل بيظهر على الموقع بعد الحفظ.</p>
        </div>
      </div>

      <Flash ok={params?.ok} err={params?.err} />

      <form action={settingsSave}>
        <div className="admin-split">
          <div className="form-card">
            <h2>هوية المنصة</h2>
            <div className="form-grid">
              <label className="field">
                <span className="label">اسم المنصة</span>
                <input className="input" name="siteName" defaultValue={settings.siteName} />
              </label>

              <label className="field">
                <span className="label">اسم الأستاذ</span>
                <input className="input" name="teacherName" defaultValue={settings.teacherName} />
              </label>

              <label className="field">
                <span className="label">المسمى</span>
                <input className="input" name="teacherTitle" defaultValue={settings.teacherTitle} />
              </label>

              <label className="field">
                <span className="label">العلامة في الهيدر</span>
                <select className="select" name="logoMark" defaultValue={settings.logoMark}>
                  <option value="spark">نجمة / شهاب</option>
                  <option value="monogram">حروف MS</option>
                </select>
              </label>

              <label className="check full">
                <input type="checkbox" name="logoShowName" defaultChecked={settings.logoShowName !== '0'} />
                <span>إظهار اسم المنصة جانب العلامة في الهيدر</span>
              </label>

              <label className="field full">
                <span className="label">وصف المنصة (بيظهر في نتائج جوجل)</span>
                <input className="input" name="tagline" defaultValue={settings.tagline} />
              </label>

              <label className="field full">
                <span className="label">شريط إعلان أعلى الصفحة الرئيسية</span>
                <input className="input" name="announcement" defaultValue={settings.announcement} placeholder="سيبها فاضية لو مش عايز شريط" />
              </label>
            </div>

            <h2 style={{ marginTop: 26 }}>الصفحة الرئيسية</h2>
            <div className="form-grid">
              <label className="field full">
                <span className="label">عنوان الهيرو</span>
                <input className="input" name="heroTitle" defaultValue={settings.heroTitle} />
              </label>

              <label className="field full">
                <span className="label">النص تحت العنوان</span>
                <textarea className="textarea" name="heroLead" defaultValue={settings.heroLead} />
              </label>
            </div>
          </div>

          <div>
            <div className="form-card">
              <h2>التواصل والدفع</h2>
              <div className="form-grid">
                <label className="field">
                  <span className="label">رقم الموبايل</span>
                  <input className="input" name="phone" defaultValue={settings.phone} dir="ltr" placeholder="01xxxxxxxxx" />
                </label>

                <label className="field">
                  <span className="label">واتساب</span>
                  <input className="input" name="whatsapp" defaultValue={settings.whatsapp} dir="ltr" placeholder="01xxxxxxxxx" />
                  <span className="hint">لو فاضي بيستخدم رقم الموبايل</span>
                </label>

                <label className="field">
                  <span className="label">رقم فودافون كاش</span>
                  <input className="input" name="vodafoneCash" defaultValue={settings.vodafoneCash} dir="ltr" />
                </label>

                <label className="field">
                  <span className="label">حساب إنستاباي</span>
                  <input className="input" name="instapay" defaultValue={settings.instapay} dir="ltr" />
                </label>

                <label className="field">
                  <span className="label">فيسبوك</span>
                  <input className="input" name="facebook" defaultValue={settings.facebook} dir="ltr" placeholder="https://facebook.com/..." />
                </label>

                <label className="field">
                  <span className="label">يوتيوب</span>
                  <input className="input" name="youtube" defaultValue={settings.youtube} dir="ltr" />
                </label>

                <label className="field">
                  <span className="label">تيليجرام</span>
                  <input className="input" name="telegram" defaultValue={settings.telegram} dir="ltr" />
                </label>
              </div>
            </div>

            <div className="form-card" style={{ marginTop: 18 }}>
              <h2>البريد الإلكتروني</h2>
              <p>تأكيد البريد واستعادة كلمة السر بيبعتوا من SMTP اللي في متغيّرات البيئة.</p>

              <div className={`alert ${mailReady ? 'alert-ok' : 'alert-error'}`} style={{ marginBottom: 16 }}>
                {mailReady
                  ? `الإرسال متظبط: ${mail.fromEmail} عبر ${mail.host}:${mail.port}`
                  : 'الإرسال مش متظبط. ضيف SMTP_HOST و SMTP_PORT و SMTP_USER و SMTP_PASS و MAIL_FROM في متغيّرات البيئة، وبعدها أعد تشغيل السيرفر.'}
              </div>

              <label className="check">
                <input type="checkbox" name="requireEmailVerification" value="1" defaultChecked={settings.requireEmailVerification === '1'} />
                <span>
                  إلزام تأكيد البريد قبل تفعيل الأكواد والشراء والامتحانات
                  <br />
                  <span className="small muted">
                    شغالة افتراضيًا. أي طالب لسه مش متأكد تقدر تأكّده بنفسك من صفحة «الطلاب» بزر واحد،
                    من غير أي بريد — والحالتين بيتسجلوا في سجل التغييرات.
                  </span>
                </span>
              </label>

              {!mailReady ? (
                <div className="alert alert-info" style={{ marginTop: 14 }}>
                  الإرسال مش متظبط، فالتأكيد بالبريد مش ممكن دلوقتي. المنصة مش بتقفل الطلاب بسبب ده:
                  الحسابات بتتأكد يدويًا من صفحة «الطلاب» لحد ما تظبط SMTP.
                </div>
              ) : null}
            </div>

            <div className="form-card" style={{ marginTop: 18 }}>
              <h2>تحقق رقم الموبايل (واتساب)</h2>
              <p>كود تحقق على واتساب عبر قالب معتمد. كل الإعدادات من متغيّرات البيئة.</p>

              <div className={`alert ${otpReady ? 'alert-ok' : 'alert-info'}`} style={{ marginBottom: 16 }}>
                {otpStatus}
              </div>

              <label className="check">
                <input type="checkbox" name="requirePhoneVerification" value="1" defaultChecked={settings.requirePhoneVerification === '1'} />
                <span>
                  إلزام تأكيد رقم الموبايل
                  <br />
                  <span className="small muted">سيبها مقفولة لحد ما القناة تبقى جاهزة، وإلا الطلاب هيتقفلوا.</span>
                </span>
              </label>
            </div>

            <div className="form-card" style={{ marginTop: 18 }}>
              <h2>عن الأستاذ</h2>
              <div className="form-grid">
                <label className="field full">
                  <span className="label">نبذة</span>
                  <textarea className="textarea" name="aboutText" defaultValue={settings.aboutText} style={{ minHeight: 150 }} />
                </label>

                <label className="field full">
                  <span className="label">جملة مقتبسة</span>
                  <input className="input" name="quote" defaultValue={settings.quote} />
                </label>

                <label className="field full">
                  <span className="label">مسار صورة الأستاذ</span>
                  <input className="input" name="teacherPhoto" defaultValue={settings.teacherPhoto} dir="ltr" placeholder="/img/teacher.png" />
                  <span className="hint">
                    الصورة الافتراضية في public/img/teacher.png. تقدر تحط صورة تانية في نفس المجلد وتكتب مسارها هنا.
                  </span>
                </label>
              </div>

              <div className="form-actions">
                <button className="btn btn-primary" type="submit">
                  <Save width={16} height={16} />
                  حفظ الإعدادات
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </>
  );
}
