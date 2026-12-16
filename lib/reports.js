import { prisma } from './db.js';
import { fmtDate, num } from './format.js';

/**
 * تقرير أسبوعي لولي الأمر.
 * الأرقام بتتحسب من نشاط الطالب الحقيقي (مشاهدة، إكمال، امتحانات، واجبات)،
 * والكلام المكتوب بيتولّد من الأرقام بقواعد ثابتة — مفيش أي خدمة خارجية بتكتبه.
 */

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** آخر 4 أسابيع، الأحدث الأول: [{ from, to, label }] */
export function recentWeeks(now = new Date(), count = 4) {
  const weeks = [];
  for (let index = 0; index < count; index += 1) {
    const to = new Date(now.getTime() - index * WEEK_MS);
    const from = new Date(to.getTime() - WEEK_MS);
    weeks.push({ from, to, label: `${fmtDate(from)} — ${fmtDate(to)}` });
  }
  return weeks;
}

export function inWindow(date, from, to) {
  if (!date) return false;
  const time = new Date(date).getTime();
  return time > from.getTime() && time <= to.getTime();
}

/** صيغة العدد بالعربي: 1 → مفرد، 2 → مثنى، 3-10 → جمع، 11+ → مفرد منصوب. */
export function countPhrase(n, one, two, few, many = one) {
  const value = Math.abs(Number(n) || 0);
  if (value === 1) return `1 ${one}`;
  if (value === 2) return two;
  if (value >= 3 && value <= 10) return `${value} ${few}`;
  return `${value} ${many}`;
}

function daysBetween(a, b) {
  return Math.floor((new Date(a).getTime() - new Date(b).getTime()) / (24 * 60 * 60 * 1000));
}

/**
 * ملخص أسبوع من صفوف النشاط.
 * views: [{ lessonId, watchSeconds }] · completions: [{ lessonId }]
 * attempts: [{ score, passScore }] · submissions: [{ score }] (score = null يعني لسه ماتصححش)
 */
export function summarizeWeek({ views = [], completions = [], attempts = [], submissions = [], lastActive = null, now = new Date() }) {
  const watchMinutes = Math.round(views.reduce((sum, row) => sum + (row.watchSeconds || 0), 0) / 60);
  const lessonsSeen = new Set(views.map((row) => row.lessonId)).size;
  const completed = completions.length;
  const examCount = attempts.length;
  const avgScore = examCount ? Math.round(attempts.reduce((sum, row) => sum + (row.score || 0), 0) / examCount) : null;
  const passed = attempts.filter((row) => (row.score || 0) >= (row.passScore ?? 50)).length;
  const graded = submissions.filter((row) => typeof row.score === 'number');
  const avgHomework = graded.length ? Math.round((graded.reduce((sum, row) => sum + row.score, 0) / graded.length) * 10) / 10 : null;
  const idleDays = lastActive ? daysBetween(now, lastActive) : null;
  const active = lessonsSeen + completed + examCount + submissions.length > 0;

  const lines = [];
  const watched = lessonsSeen
    ? `اتفرج على ${countPhrase(lessonsSeen, 'حصة', 'حصتين', 'حصص')} (${num(watchMinutes)} دقيقة)`
    : '';
  const finished = completed ? `خلّص ${countPhrase(completed, 'حصة', 'حصتين', 'حصص')} لآخرها` : '';
  if (watched && finished) {
    lines.push(`${watched} و${finished}.`);
  } else if (watched) {
    lines.push(`${watched} لسه ماخلّصش ولا واحدة منهم.`);
  } else if (finished) {
    lines.push(`خلّص ${countPhrase(completed, 'حصة', 'حصتين', 'حصص')} لآخرها.`);
  }
  if (examCount) {
    const passedPhrase = passed === 0
      ? 'ومانجحش في ولا واحد'
      : passed === 1 ? 'ونجح في واحد منهم' : `ونجح في ${passed === 2 ? 'اتنين' : num(passed)} منهم`;
    if (examCount === 1) {
      lines.push(`عمل امتحان واحد، متوسط ${num(avgScore)}٪، ${passed ? 'ونجح فيه' : 'ومانجحش فيه'}.`);
    } else {
      lines.push(`عمل ${countPhrase(examCount, 'امتحان', 'امتحانين', 'امتحانات')}، متوسط ${num(avgScore)}٪، ${passedPhrase}.`);
    }
  }
  if (submissions.length) {
    lines.push(
      avgHomework === null
        ? `سلّم ${countPhrase(submissions.length, 'واجب', 'واجبين', 'واجبات')}، لسه في انتظار التصحيح.`
        : `سلّم ${countPhrase(submissions.length, 'واجب', 'واجبين', 'واجبات')}، واتصحح ${countPhrase(graded.length, 'واحد', 'اتنين', 'منهم')} بمتوسط ${num(avgHomework)} من 10.`,
    );
  }

  // lastSeen بتتكلم عن المذاكرة نفسها، مش عن دخول الحساب
  const lastSeen = idleDays === null
    ? 'لسه مفيش أي مذاكرة مسجلة على الحساب'
    : idleDays === 0 ? 'دخل الحساب بس من غير ما يذاكر'
    : idleDays === 1 ? 'آخر مذاكرة كانت امبارح'
    : `آخر مذاكرة كانت قبل ${num(idleDays)} يوم`;

  let headline;
  if (!active) {
    headline = idleDays === null
      ? 'مفيش نشاط مسجل على الحساب الأسبوع ده.'
      : idleDays === 0
        ? 'مفيش نشاط الأسبوع ده (دخل الحساب بس).'
        : `مفيش نشاط الأسبوع ده، ${lastSeen}.`;
  } else if (examCount && avgScore >= 80) {
    headline = 'أسبوع قوي: مذاكرة منتظمة ونتايج عالية.';
  } else if (examCount && avgScore < 50) {
    headline = 'الأسبوع فيه مجهود، بس النتايج تحت النص — محتاج مراجعة.';
  } else if (!examCount) {
    headline = 'أسبوع مذاكرة من غير امتحان — محتاج يتأكد إن اللي ذاكره ثبت.';
  } else {
    headline = 'أسبوع كويس: فيه نشاط ونتايج مقبولة.';
  }

  let advice = null;
  if (!active) {
    advice = 'الأحسن تسأله هو بنفسه وتشوف لو محتاج مساعدة في تنظيم وقته.';
  } else if (!examCount) {
    advice = 'شجّعه يعمل امتحان قصير على اللي ذاكره الأسبوع ده.';
  } else if (avgScore < 50) {
    advice = 'خليه يراجع الحصص اللي جاب فيها درجات قليلة ويعيد الامتحان.';
  } else if (submissions.length === 0) {
    advice = 'الواجبات مفيش عليها تسليم الأسبوع ده — متابعة الواجب بتفرق.';
  }

  return {
    watchMinutes,
    lessonsSeen,
    completed,
    examCount,
    avgScore,
    passed,
    submitted: submissions.length,
    gradedCount: graded.length,
    avgHomework,
    idleDays,
    lastSeen,
    active,
    inactive: !active,
    headline,
    lines,
    advice,
  };
}

/** كل نشاط الطالب من تاريخ معين — 4 استعلامات بس مهما كان عدد الأسابيع. */
export async function loadStudentTimeline(studentId, since) {
  const [views, completions, attempts, submissions, user] = await Promise.all([
    prisma.lessonView.findMany({
      where: { userId: studentId, lastAt: { gte: since } },
      select: { lessonId: true, watchSeconds: true, lastAt: true },
    }),
    prisma.lessonProgress.findMany({
      where: { userId: studentId, completedAt: { gte: since } },
      select: { lessonId: true, completedAt: true },
    }),
    prisma.attempt.findMany({
      where: { userId: studentId, status: 'submitted', submittedAt: { gte: since } },
      select: { score: true, submittedAt: true, exam: { select: { passScore: true } } },
    }),
    prisma.submission.findMany({
      where: { userId: studentId, submittedAt: { gte: since } },
      select: { score: true, submittedAt: true },
    }),
    prisma.user.findUnique({ where: { id: studentId }, select: { lastLoginAt: true } }),
  ]);

  return {
    views,
    completions,
    attempts: attempts.map((row) => ({ score: row.score, passScore: row.exam.passScore, submittedAt: row.submittedAt })),
    submissions,
    lastLoginAt: user?.lastLoginAt || null,
  };
}

/** كل لحظات النشاط في التايم لاين (مشاهدة، إكمال، امتحان، واجب، دخول) كأرقام وقت. */
export function activityStamps(timeline) {
  return [
    ...(timeline.views || []).map((row) => row.lastAt),
    ...(timeline.completions || []).map((row) => row.completedAt),
    ...(timeline.attempts || []).map((row) => row.submittedAt),
    ...(timeline.submissions || []).map((row) => row.submittedAt),
    timeline.lastLoginAt,
  ].filter(Boolean).map((value) => new Date(value).getTime());
}

/** آخر لحظة نشاط في التايم لاين كله. */
export function lastActivityOf(timeline) {
  const stamps = activityStamps(timeline);
  return stamps.length ? new Date(Math.max(...stamps)) : null;
}

/** ملخص أسبوع واحد من تايم لاين واحد. */
export function weekFromTimeline(timeline, week) {
  const { from, to } = week;
  const pick = (rows, key) => rows.filter((row) => inWindow(row[key], from, to));
  const views = pick(timeline.views, 'lastAt');
  const completions = pick(timeline.completions, 'completedAt');
  const attempts = pick(timeline.attempts, 'submittedAt');
  const submissions = pick(timeline.submissions, 'submittedAt');

  // آخر نشاط: جوه الأسبوع لو فيه، وإلا آخر حاجة حصلت قبله (بشرط تكون قبل بدايته).
  // النشاط اللي بعد آخر الأسبوع مش تابع للأسبوع ده، فمابيتحسبش عليه.
  const stamps = activityStamps(timeline);
  const inside = stamps.filter((time) => time > from.getTime() && time <= to.getTime());
  const before = stamps.filter((time) => time <= from.getTime());
  const lastActive = inside.length
    ? new Date(Math.max(...inside))
    : before.length ? new Date(Math.max(...before)) : null;
  // و«قبل كام يوم» بتتحسب من آخر الأسبوع نفسه، عشان تقرير أسبوع قديم ميقولش رقم غلط
  return summarizeWeek({ views, completions, attempts, submissions, lastActive, now: to });
}
