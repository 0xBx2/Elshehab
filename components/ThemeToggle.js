'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from '@/components/icons';

const KEY = 'elshehab-theme';

/** زرار تبديل الثيم — بيحفظ الاختيار على الجهاز وبيغيّر data-theme على <html>. */
export default function ThemeToggle() {
  const [theme, setTheme] = useState('dark');

  useEffect(() => {
    const current = document.documentElement.getAttribute('data-theme');
    setTheme(current === 'light' ? 'light' : 'dark');
  }, []);

  function toggle() {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(KEY, next);
    } catch {
      /* التخزين مقفول: التغيير بيفضل للصفحة الحالية بس */
    }
  }

  const label = theme === 'dark' ? 'تحويل للوضع الفاتح' : 'تحويل للوضع الغامق';

  return (
    <button className="theme-toggle" type="button" onClick={toggle} aria-label={label} title={label}>
      {theme === 'dark' ? <Sun /> : <Moon />}
    </button>
  );
}
