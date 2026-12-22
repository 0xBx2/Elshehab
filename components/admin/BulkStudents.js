'use client';

/**
 * اختيار طلاب للعمليات الجماعية: الشيك بوكس جوه <summary>،
 * فلازم يوقف انتشار الضغطة عشان مايفتحش/يقفلش الكارت.
 */
export function BulkCheckbox({ id, formId = 'students-bulk' }) {
  return (
    <label
      className="bulk-check"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      {/* form= عشان الفورم الأب مش بيغلّف الصفوف: الفورم جوه فورم ممنوع في HTML */}
      <input type="checkbox" name="ids" value={id} form={formId} />
    </label>
  );
}

export default function BulkBar({ courses }) {
  return (
    <div className="bulk-bar">
      <b className="small">العمليات الجماعية</b>
      <select className="select" name="action" defaultValue="activate" required>
        <option value="activate">تفعيل الحسابات</option>
        <option value="deactivate">إيقاف الحسابات</option>
        <option value="grade">تغيير الصف</option>
        <option value="enroll">فتح كورس</option>
        <option value="verify">تأكيد الحسابات</option>
      </select>
      <select className="select" name="grade" defaultValue="">
        <option value="">الصف (لتغيير الصف)</option>
        <option value="1">الصف الأول الثانوي</option>
        <option value="2">الصف الثاني الثانوي</option>
        <option value="3">الصف الثالث الثانوي</option>
      </select>
      <select className="select" name="courseId" defaultValue="">
        <option value="">الكورس (لفتح كورس)</option>
        {courses.map((course) => (
          <option key={course.id} value={course.id}>{course.title}</option>
        ))}
      </select>
      <select className="select" name="days" defaultValue="30">
        <option value="30">٣٠ يوم</option>
        <option value="60">٦٠ يوم</option>
        <option value="90">٩٠ يوم</option>
        <option value="0">من غير انتهاء</option>
      </select>
      <button className="btn btn-primary btn-sm" type="submit">طبّق على المختار</button>
    </div>
  );
}
