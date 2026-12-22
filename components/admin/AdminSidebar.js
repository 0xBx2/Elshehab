'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { BookOpen, Cap, Chart, Clipboard, Grid, Home, Lock, Shield, Ticket, Wallet } from '@/components/icons';
import { BuretteMark, FlaskMark, TubeMark } from '@/components/chem/Illustrations';
import { TERMS } from '@/lib/labels';

const GROUPS = [
  {
    title: 'نظرة عامة',
    items: [{ href: '/admin', label: 'الرئيسية', icon: Chart, exact: true }],
  },
  {
    title: 'المحتوى',
    items: [
      { href: '/admin/courses', label: TERMS.course.theMany, icon: FlaskMark },
      { href: '/admin/exams', label: 'الامتحانات', icon: TubeMark },
      { href: '/admin/question-bank', label: 'بنك الأسئلة', icon: Clipboard },
      { href: '/admin/homework', label: 'الواجبات', icon: Clipboard },
      { href: '/admin/lab', label: 'محتوى المعمل', icon: BookOpen },
      { href: '/admin/laws', label: 'قوانين المعمل', icon: BookOpen },
    ],
  },
  {
    title: 'الطلاب',
    items: [
      { href: '/admin/students', label: 'الطلاب والاشتراكات', icon: Cap },
      { href: '/admin/parents', label: 'أولياء الأمور', icon: Shield },
      { href: '/admin/activity', label: 'سجل النشاط', icon: Chart },
      { href: '/admin/codes', label: 'أكواد الاشتراك', icon: Ticket },
      { href: '/admin/admins', label: 'حسابات الإدارة', icon: Shield },
      { href: '/admin/security', label: 'أمان الحساب', icon: Lock },
      { href: '/admin/wallet', label: 'المحفظة', icon: BuretteMark },
    ],
  },
  {
    title: 'الموقع',
    items: [
      { href: '/admin/health', label: 'صحة النظام', icon: Chart },
      { href: '/admin/settings', label: 'الإعدادات', icon: Grid },
      { href: '/', label: 'فتح الموقع', icon: Home, external: true },
    ],
  },
];

export default function AdminSidebar() {
  const pathname = usePathname() || '/admin';
  const [open, setOpen] = useState(false);

  // أي انتقال بين صفحة وصفحة بيقفل القائمة على الموبايل
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const isActive = (item) => {
    if (item.external) return false;
    if (item.exact) return pathname === item.href;
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  return (
    <>
    <button
      className="admin-menu-btn"
      type="button"
      aria-expanded={open}
      aria-controls="admin-side-nav"
      onClick={() => setOpen((value) => !value)}
    >
      <Grid />
      قائمة اللوحة
      <span className={`admin-menu-chevron${open ? ' is-open' : ''}`} aria-hidden="true">▾</span>
    </button>

    <nav id="admin-side-nav" className={`admin-side${open ? ' is-open' : ''}`} aria-label="لوحة التحكم">
      {GROUPS.map((group) => (
        <div key={group.title}>
          <div className="side-title">{group.title}</div>
          {group.items.map((item) => {
            const Icon = item.icon;
            return (
              <a
                key={item.href}
                href={item.href}
                className={`side-link${isActive(item) ? ' is-active' : ''}`}
                target={item.external ? '_blank' : undefined}
                rel={item.external ? 'noopener noreferrer' : undefined}
              >
                <Icon />
                {item.label}
              </a>
            );
          })}
        </div>
      ))}
    </nav>
    </>
  );
}
