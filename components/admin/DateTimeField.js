'use client';

import { useState } from 'react';

const MONTHS = [
  'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
  'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
];

const pad = (value) => String(value).padStart(2, '0');

/**
 * اختيار ميعاد بالعربي: يوم وشهر وسنة وساعة، بدل حقل التاريخ الإنجليزي الافتراضي.
 * mode="date" بيشيل الساعة ويبعت تاريخ بس (YYYY-MM-DD) — نفس المكوّن، مش مكوّن تاني.
 */
export default function DateTimeField({
  name,
  label = 'آخر ميعاد',
  required = false,
  mode = 'datetime',
  defaultValue = '',
  toggleLabel = 'في ميعاد تسليم',
  defaultOn = false,
  hideToggle = false,
}) {
  const dateOnly = mode === 'date';
  const preset = /^\d{4}-\d{2}-\d{2}/.test(String(defaultValue || '')) ? String(defaultValue) : '';
  const today = new Date();
  const [on, setOn] = useState(hideToggle ? true : defaultOn || Boolean(preset));
  const [day, setDay] = useState(preset ? Number(preset.slice(8, 10)) : today.getDate());
  const [month, setMonth] = useState(preset ? Number(preset.slice(5, 7)) : today.getMonth() + 1);
  const [year, setYear] = useState(preset ? Number(preset.slice(0, 4)) : today.getFullYear());
  const [hour, setHour] = useState(20);
  const [minute, setMinute] = useState(0);

  const value = dateOnly ? `${year}-${pad(month)}-${pad(day)}` : `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}`;
  const daysInMonth = new Date(year, month, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, index) => index + 1);
  const years = [today.getFullYear(), today.getFullYear() + 1, today.getFullYear() + 2];
  const hours = Array.from({ length: 24 }, (_, index) => index);
  const minutes = [0, 15, 30, 45];

  return (
    <div className="dt-field">
      <span className="dt-label">{label}</span>
      {hideToggle ? null : (
        <label className="dt-toggle">
          <input
            type="checkbox"
            className="dt-toggle-input"
            checked={on}
            onChange={(event) => setOn(event.target.checked)}
          />{' '}
          {toggleLabel}
        </label>
      )}

      {on ? (
        <div className="dt-row">
          <select aria-label="اليوم" value={day} onChange={(event) => setDay(Number(event.target.value))}>
            {days.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          <select aria-label="الشهر" value={month} onChange={(event) => setMonth(Number(event.target.value))}>
            {MONTHS.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
          </select>
          <select aria-label="السنة" value={year} onChange={(event) => setYear(Number(event.target.value))}>
            {years.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
          {dateOnly ? null : (
            <>
              <span className="dt-sep">الساعة</span>
              <select aria-label="الساعة" value={hour} onChange={(event) => setHour(Number(event.target.value))}>
                {hours.map((value) => <option key={value} value={value}>{pad(value)}</option>)}
              </select>
              <select aria-label="الدقيقة" value={minute} onChange={(event) => setMinute(Number(event.target.value))}>
                {minutes.map((value) => <option key={value} value={value}>{pad(value)}</option>)}
              </select>
            </>
          )}
          <input type="hidden" name={name} value={value} />
        </div>
      ) : (
        <input type="hidden" name={name} value="" required={required} />
      )}
    </div>
  );
}
