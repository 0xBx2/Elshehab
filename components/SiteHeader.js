'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Brand } from './Logo';
import { Bell, Close, LogOut, Menu } from './icons';
import ThemeToggle from '@/components/ThemeToggle';
import { logoutAction } from '@/lib/actions/auth';
import { TERMS } from '@/lib/labels';

const NAV = [
  { href: '/', label: 'الرئيسية' },
  { href: '/courses', label: TERMS.course.theMany },
  { href: '/lab', label: 'المعمل' },
  { href: '/about', label: 'عن الأستاذ' },
  { href: '/contact', label: 'تواصل' },
  { href: '/search', label: 'بحث' },
];

export default function SiteHeader({ settings, user, unread = 0 }) {
  const pathname = usePathname() || '/';
  const [open, setOpen] = useState(false);

  const isActive = (href) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  const homeHref = user?.role === 'admin' ? '/admin' : user?.role === 'parent' ? '/parent' : '/dashboard';
  const links = NAV.map((item) => (
    <a key={item.href} href={item.href} className={`nav-link${isActive(item.href) ? ' is-active' : ''}`}>
      {item.label}
    </a>
  ));

  return (
    <header className="site-head">
      <div className="wrap head-inner">
        <Brand settings={settings} />

        <nav className="site-nav" aria-label="التنقل الرئيسي">
          {links}
        </nav>

        <div className="head-actions">
          <ThemeToggle />
          {user ? (
            <>
              {user.role === 'admin' && (
                <a className="btn btn-ghost btn-sm" href="/admin">
                  لوحة التحكم
                </a>
              )}
              {user.role === 'student' ? (
                <>
                  <a className="btn btn-ghost btn-sm" href="/homework">
                    واجباتي
                  </a>
                  <a className="btn btn-ghost btn-sm" href="/account/password">
                    كلمة السر
                  </a>
                  <a className="icon-btn" href="/notifications" title="الإشعارات" aria-label="الإشعارات">
                    <Bell width={18} height={18} />
                    {unread ? <span className="notif-badge">{unread > 9 ? '9+' : unread}</span> : null}
                  </a>
                </>
              ) : null}
              <a className="account-chip" href={homeHref} title={user.name}>
                <span className="account-initial">{user.name.trim().charAt(0)}</span>
                <span className="account-name">{user.name.split(' ')[0]}</span>
              </a>
              <form action={logoutAction}>
                <button className="btn btn-quiet logout-btn" type="submit" aria-label="تسجيل الخروج" title="تسجيل الخروج">
                  <LogOut width={17} height={17} />
                </button>
              </form>
            </>
          ) : (
            <>
              <a className="btn btn-ghost btn-sm" href="/login">
                تسجيل الدخول
              </a>
              <a className="btn btn-primary btn-sm" href="/signup">
                ابدأ الآن
              </a>
            </>
          )}
          <button
            className="menu-btn"
            type="button"
            aria-label={open ? 'إغلاق القائمة' : 'فتح القائمة'}
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <Close /> : <Menu />}
          </button>
        </div>
      </div>

      <div className={`mobile-nav${open ? ' is-open' : ''}`}>
        {NAV.map((item) => (
          <a key={item.href} href={item.href} onClick={() => setOpen(false)}>
            {item.label}
          </a>
        ))}
        {user ? (
          <div className="row">
            <a className="btn btn-ghost btn-sm" href={homeHref} onClick={() => setOpen(false)}>
              حسابي
            </a>
            {user.role === 'student' ? (
              <>
                <a className="btn btn-ghost btn-sm" href="/homework" onClick={() => setOpen(false)}>
                  واجباتي
                </a>
                <a className="btn btn-ghost btn-sm" href="/notifications" onClick={() => setOpen(false)}>
                  الإشعارات{unread ? ` (${unread})` : ''}
                </a>
              </>
            ) : null}
            {user.role === 'admin' && (
              <a className="btn btn-ghost btn-sm" href="/admin" onClick={() => setOpen(false)}>
                لوحة التحكم
              </a>
            )}
          </div>
        ) : (
          <div className="row">
            <a className="btn btn-ghost btn-sm" href="/login" onClick={() => setOpen(false)}>
              تسجيل الدخول
            </a>
            <a className="btn btn-primary btn-sm" href="/signup" onClick={() => setOpen(false)}>
              ابدأ الآن
            </a>
          </div>
        )}
      </div>
    </header>
  );
}
