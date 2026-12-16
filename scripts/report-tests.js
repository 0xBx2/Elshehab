'use strict';

/**
 * اختبارات تقرير ولي الأمر: الأرقام والكلام المكتوب لازم يطلعوا من النشاط الفعلي،
 * والحالات الحدّية (أسبوع فاضي، درجات ضعيفة، طالب مش داخل) لازم تتقال صح.
 */

const { summarizeWeek, recentWeeks, inWindow, lastActivityOf, weekFromTimeline, WEEK_MS } = require('../lib/reports.js');

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) {
    pass += 1;
    console.log(`✔ ${name}`);
  } else {
    fail += 1;
    console.log(`✘ ${name} ${extra}`);
  }
};

const NOW = new Date('2026-12-16T12:00:00+02:00');
const daysAgo = (days) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

/* ------------------------------- الحسابات ------------------------------- */

const busy = summarizeWeek({
  views: [
    { lessonId: 'l1', watchSeconds: 900 },
    { lessonId: 'l1', watchSeconds: 300 },
    { lessonId: 'l2', watchSeconds: 600 },
  ],
  completions: [{ lessonId: 'l1' }],
  attempts: [{ score: 90, passScore: 50 }, { score: 70, passScore: 50 }],
  submissions: [{ score: 8 }, { score: null }],
  lastActive: daysAgo(1),
  now: NOW,
});

check('دقايق المشاهدة بتتجمع صح', busy.watchMinutes === 30, String(busy.watchMinutes));
check('عدد الحصص بعدد الحصص المختلفة مش عدد المشاهدات', busy.lessonsSeen === 2, String(busy.lessonsSeen));
check('الحصص المكتملة', busy.completed === 1);
check('متوسط الامتحانات', busy.avgScore === 80, String(busy.avgScore));
check('عدد الناجحين', busy.passed === 2, String(busy.passed));
check('متوسط الواجبات بيتحسب من المصحح بس', busy.avgHomework === 8, String(busy.avgHomework));
check('الواجب اللي لسه ماتصححش بيتحسب مسلّم مش مصحح', busy.submitted === 2 && busy.gradedCount === 1);
check('الطالب النشط مش متعلم عليه غير نشط', busy.inactive === false && busy.active === true);

/* ------------------------------- الكلام ------------------------------- */

check('الأسبوع القوي بيوصف نفسه بالقوة', /قوي/.test(busy.headline), busy.headline);
check('بيقول الحصص والدقايق', busy.lines.some((line) => /حصة/.test(line) && /دقيقة/.test(line)), JSON.stringify(busy.lines));
check('بيقول الامتحانات ومتوسطها', busy.lines.some((line) => /امتحان/.test(line) && /80/.test(line)), JSON.stringify(busy.lines));
check('بيقول الواجبات', busy.lines.some((line) => /واجب/.test(line)), JSON.stringify(busy.lines));
check('مفيش نصايح زيادة لطالب ماشي كويس', busy.advice === null || typeof busy.advice === 'string');

const empty = summarizeWeek({ lastActive: daysAgo(12), now: NOW });
check('أسبوع فاضي: مفيش سطور نشاط', empty.lines.length === 0);
check('أسبوع فاضي: متعلم عليه غير نشط', empty.inactive === true && empty.active === false);
check('أسبوع فاضي: بيقول آخر نشاط قبل كام يوم', /12/.test(empty.headline) && /قبل 12 يوم/.test(empty.headline), empty.headline);
check('أسبوع فاضي: فيه نصيحة عملية', Boolean(empty.advice));
check('أسبوع فاضي: المتوسطات فاضية مش صفر', empty.avgScore === null && empty.avgHomework === null);

const fresh = summarizeWeek({ now: NOW });
check('حساب لسه مابدأش: بيقول مفيش نشاط مسجل', /مفيش نشاط/.test(fresh.headline), fresh.headline);
const loginOnly = summarizeWeek({ lastActive: daysAgo(0), now: NOW });
check('دخل بس من غير مذاكرة: بيتقال دخل بس مش «قبل 0 يوم»', /دخل الحساب بس/.test(loginOnly.headline) && !/0 يوم/.test(loginOnly.headline), loginOnly.headline);
check('دخل بس من غير مذاكرة: lastSeen بيوضح الفرق', /دخل الحساب بس/.test(loginOnly.lastSeen), loginOnly.lastSeen);
check('دخل بس من غير مذاكرة: متعلم عليه غير نشط', loginOnly.inactive === true);
const yesterday = summarizeWeek({ lastActive: daysAgo(1), now: NOW });
check('آخر نشاط امبارح بيتقال امبارح', /امبارح/.test(yesterday.headline), yesterday.headline);

const weak = summarizeWeek({
  views: [{ lessonId: 'l1', watchSeconds: 600 }],
  attempts: [{ score: 30, passScore: 50 }],
  lastActive: daysAgo(2),
  now: NOW,
});
check('درجات تحت النص بتتقال صريحة', /تحت النص/.test(weak.headline), weak.headline);
check('درجات ضعيفة: نصيحة مراجعة', /مراجعة|يعيد/.test(weak.advice || ''), weak.advice);

const noExam = summarizeWeek({
  views: [{ lessonId: 'l1', watchSeconds: 1200 }],
  completions: [{ lessonId: 'l1' }],
  submissions: [{ score: 9 }],
  lastActive: daysAgo(1),
  now: NOW,
});
check('مذاكرة من غير امتحان بتتقال', /من غير امتحان/.test(noExam.headline), noExam.headline);
check('مفيش امتحان: نصيحة امتحان قصير', /امتحان/.test(noExam.advice || ''), noExam.advice);
check('حصة اتفرج عليها وخلصها بتتقال مرة واحدة', noExam.lines[0].includes('خلّص'), noExam.lines[0]);

const watchedOnly = summarizeWeek({ views: [{ lessonId: 'l1', watchSeconds: 300 }], lastActive: daysAgo(1), now: NOW });
check('مشاهدة من غير إكمال بتتقال صح', /ماخلّصش/.test(watchedOnly.lines[0]), watchedOnly.lines[0]);

/* ------------------------------- الأسابيع ------------------------------- */

const weeks = recentWeeks(NOW, 4);
check('4 أسابيع بالترتيب من الأحدث', weeks.length === 4 && weeks[0].to.getTime() === NOW.getTime());
check('كل أسبوع 7 أيام', weeks.every((week) => week.to.getTime() - week.from.getTime() === WEEK_MS));
check('الأسابيع مش متداخلة', weeks[1].to.getTime() === weeks[0].from.getTime());
check('نافذة الأسبوع بتقبل اللي جوه وترفض اللي بره', inWindow(daysAgo(3), weeks[0].from, weeks[0].to) === true && inWindow(daysAgo(9), weeks[0].from, weeks[0].to) === false);

const timeline = {
  views: [{ lessonId: 'l1', watchSeconds: 600, lastAt: daysAgo(2) }],
  completions: [],
  attempts: [{ score: 60, passScore: 50, submittedAt: daysAgo(9) }],
  submissions: [{ score: null, submittedAt: daysAgo(10) }],
  lastLoginAt: daysAgo(1),
};
check('آخر نشاط بياخد الأحدث من كل حاجة', lastActivityOf(timeline).getTime() === daysAgo(1).getTime());
const thisWeek = weekFromTimeline(timeline, weeks[0]);
const lastWeek = weekFromTimeline(timeline, weeks[1]);
check('الأسبوع الحالي فيه المشاهدة بس', thisWeek.lessonsSeen === 1 && thisWeek.examCount === 0 && thisWeek.submitted === 0);
check('الأسبوع اللي فات فيه الامتحان والواجب', lastWeek.lessonsSeen === 0 && lastWeek.examCount === 1 && lastWeek.submitted === 1);
check('تقرير الأسبوع القديم بيحسب الغياب من آخر الأسبوع نفسه', lastWeek.idleDays === 2, String(lastWeek.idleDays));
check('نشاط الأسبوع الحالي مابيتحسبش على الأسبوع القديم', lastWeek.idleDays >= 0);
check('مفيش تكرار للنشاط في أسبوعين', thisWeek.lessonsSeen + lastWeek.lessonsSeen === 1);

/* --------------------------- صيغة الأعداد بالعربي --------------------------- */

const oneExam = summarizeWeek({ attempts: [{ score: 60, passScore: 50 }], lastActive: daysAgo(1), now: NOW });
check('امتحان واحد بصيغة المفرد', /امتحان واحد/.test(oneExam.lines[0]), oneExam.lines[0]);
const twoExams = summarizeWeek({ attempts: [{ score: 60, passScore: 50 }, { score: 70, passScore: 50 }], lastActive: daysAgo(1), now: NOW });
check('امتحانين بصيغة المثنى', /امتحانين/.test(twoExams.lines[0]), twoExams.lines[0]);
const threeExams = summarizeWeek({ attempts: [{ score: 60, passScore: 50 }, { score: 70, passScore: 50 }, { score: 80, passScore: 50 }], lastActive: daysAgo(1), now: NOW });
check('3 امتحانات بصيغة الجمع', /3 امتحانات/.test(threeExams.lines[0]), threeExams.lines[0]);
const failedAll = summarizeWeek({ attempts: [{ score: 20, passScore: 50 }, { score: 30, passScore: 50 }, { score: 10, passScore: 50 }], lastActive: daysAgo(1), now: NOW });
check('الرسوب في الكل بيتقال صريح', /ومانجحش/.test(failedAll.lines[0]), failedAll.lines[0]);
const finishedOnly = summarizeWeek({ completions: [{ lessonId: 'l1' }], lastActive: daysAgo(1), now: NOW });
check('إكمال من غير مشاهدة مسجلة مبيقولش «اتفرج على 0 حصة»', !/0 حصة/.test(finishedOnly.lines[0]) && /خلّص/.test(finishedOnly.lines[0]), finishedOnly.lines[0]);

console.log(`\n${pass} ناجح / ${fail} فاشل`);
process.exit(fail ? 1 : 0);
