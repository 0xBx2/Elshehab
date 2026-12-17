import { requireAdmin } from '@/lib/auth';
import StudentsImport from '@/components/admin/StudentsImport';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'استيراد طلاب — لوحة الإدارة' };

export default async function ImportStudentsPage() {
  await requireAdmin();

  return (
    <>
      <div className="admin-head">
        <div>
          <h1>استيراد طلاب من CSV</h1>
          <p>
            ارفع ملف من إكسل (CSV) أو الصق المحتوى. بنعرض كل صف وحالته قبل ما نعمل أي حساب، والصفوف
            اللي فيها مشكلة أو أرقام مسجلة بتتخطى من غير ما توقف الباقي.
          </p>
        </div>
        <a className="btn btn-quiet btn-sm" href="/admin/students">رجوع للطلاب</a>
      </div>

      <StudentsImport />
    </>
  );
}
