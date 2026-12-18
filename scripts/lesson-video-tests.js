'use strict';

require('./test-guard.js').assertDisposableTestEnv();

/**
 * اختبار فصول الفيديو والأسئلة التفاعلية:
 * الأدمن بيضيف فصل وسؤال، الطالب بيشوف الفصول ويقفز بيها،
 * السؤال بيوقف الفيديو وبيتجاوب مرة واحدة ومابيرجعش تاني.
 */

const puppeteer = require('puppeteer-core');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const { createTestStudent, removeTestStudent } = require('./test-fixtures.js');

const prisma = new PrismaClient();
const BASE = process.env.BASE_URL || 'http://127.0.0.1:3112';
const s = (ms) => new Promise((r) => setTimeout(r, ms));
const STAMP = String(Date.now()).slice(-6);

let pass = 0;
let fail = 0;
const check = (name, ok, extra = '') => {
  if (ok) { pass += 1; console.log(`✔ ${name}`); } else { fail += 1; console.log(`✘ ${name} ${extra}`); }
};

const bodyText = (page) => page.evaluate(() => document.body.innerText);

async function login(page, identifier, password) {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle2' });
  await s(800);
  await page.type('input[name="identifier"]', identifier);
  await page.type('input[name="password"]', password);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'networkidle2' }).catch(() => {}),
    page.click('button[type=submit]'),
  ]);
  await s(900);
  return page.url();
}

(async () => {
  let admin = null;
  let student = null;
  let course = null;
  let lesson = null;
  let browser = null;

  try {
    course = await prisma.course.findFirst({ select: { id: true } });
    if (!course) throw new Error('مفيش كورس في قاعدة الاختبار');
    // حصة بفيديو مرفوع: المشغل المدمج هو اللي بيعرض الفصول والأسئلة
    const baseLesson = await prisma.lesson.findFirst({ where: { courseId: course.id }, select: { title: true, duration: true } });
    if (!baseLesson) throw new Error('مفيش حصة في قاعدة الاختبار');
    lesson = await prisma.lesson.create({
      data: {
        courseId: course.id,
        title: `حصة فيديو ${STAMP}`,
        videoFile: 'test-video.mp4',
        duration: baseLesson.duration || 22,
        isFree: true,
        sortOrder: 95,
      },
      select: { id: true, title: true },
    });

    const adminPhone = `0155${STAMP}0`.slice(0, 11);
    const adminPass = `admin-pass-${STAMP}`;
    admin = await prisma.user.create({
      data: {
        name: `أدمن فيديو ${STAMP}`, phone: adminPhone, role: 'admin',
        passwordHash: bcrypt.hashSync(adminPass, 4), mustChangePassword: false, isActive: true,
      },
    });
    student = await createTestStudent(prisma, { enrollIn: course.id });

    browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
    const adminContext = await browser.createBrowserContext();
    const adminPage = await adminContext.newPage();
    await adminPage.setViewport({ width: 1280, height: 1000 });
    await login(adminPage, adminPhone, adminPass);

    // ── الأدمن: فصلين وسؤال
    const lessonAdminUrl = `${BASE}/admin/courses/${course.id}/lessons/${lesson.id}`;
    await adminPage.goto(lessonAdminUrl, { waitUntil: 'networkidle2' });
    await s(900);
    let text = await bodyText(adminPage);
    check('صفحة إدارة الحصة فيها قسم الفصول', /فصول الحصة/.test(text), text.slice(0, 200));
    check('وفيها قسم أسئلة الفيديو', /أسئلة داخل الفيديو/.test(text), text.slice(0, 200));

    const addChapter = async (title, start) => {
      await adminPage.evaluate(({ title: t, start: st }) => {
        const form = [...document.querySelectorAll('form')].find((node) => node.querySelector('input[name="startSeconds"]'));
        form.querySelector('input[name="title"]').value = t;
        form.querySelector('input[name="startSeconds"]').value = String(st);
        form.querySelector('button[type="submit"]').click();
      }, { title, start });
      await s(1600);
    };
    await addChapter('مقدمة', 0);
    await addChapter('القوانين', 60);

    const chapters = await prisma.lessonChapter.findMany({ where: { lessonId: lesson.id }, orderBy: { startSeconds: 'asc' } });
    check('الفصلين اتحفظوا', chapters.length === 2, String(chapters.length));
    check('وقت البداية صح', chapters[0]?.startSeconds === 0 && chapters[1]?.startSeconds === 60, chapters.map((c) => c.startSeconds).join(','));

    await adminPage.evaluate(() => {
      const form = [...document.querySelectorAll('form')].find((node) => node.querySelector('input[name="atSeconds"]'));
      form.querySelector('input[name="text"]').value = 'إيه رمز الصوديوم؟';
      form.querySelector('input[name="opt1"]').value = 'Na';
      form.querySelector('input[name="opt2"]').value = 'So';
      form.querySelector('select[name="correctIndex"]').value = '0';
      form.querySelector('input[name="atSeconds"]').value = '10';
      form.querySelector('input[name="explanation"]').value = 'من Natrium';
      form.querySelector('button[type="submit"]').click();
    });
    await s(1800);
    const questions = await prisma.lessonQuestion.findMany({ where: { lessonId: lesson.id } });
    check('السؤال اتحفظ عند الثانية 10', questions.length === 1 && questions[0].atSeconds === 10, JSON.stringify(questions.map((q) => q.atSeconds)));

    // ── الطالب: الفصول ظاهرة والقفز بيشتغل
    const studentContext = await browser.createBrowserContext();
    const studentPage = await studentContext.newPage();
    await studentPage.setViewport({ width: 1280, height: 1000 });
    await login(studentPage, student.phone, student.password);
    const lessonUrl = `${BASE}/courses/${course.id}/lessons/${lesson.id}`;
    await studentPage.goto(lessonUrl, { waitUntil: 'networkidle2' });
    await s(900);
    text = await bodyText(studentPage);
    check('الطالب بيشوف فصول الحصة', /فصول الحصة/.test(text) && /القوانين/.test(text), text.slice(0, 300));

    const seeked = await studentPage.evaluate(() => {
      const button = [...document.querySelectorAll('.chapter-row')].find((node) => node.innerText.includes('القوانين'));
      const video = document.querySelector('video');
      button.click();
      return video ? video.currentTime : -1;
    });
    check('الضغط على الفصل بينقل الفيديو للوقت', seeked >= 55, String(seeked));

    // ── السؤال بيوقف الفيديو
    await studentPage.evaluate(() => {
      const video = document.querySelector('video');
      Object.defineProperty(video, 'currentTime', { value: 10, configurable: true });
      video.dispatchEvent(new Event('timeupdate'));
    });
    // React بيعيد الرسم بعد الحدث، فالانتظار جزء من الفحص
    let quiz = false;
    for (let i = 0; i < 20; i += 1) {
      await s(200);
      quiz = await studentPage.evaluate(() => Boolean(document.querySelector('.video-quiz')));
      if (quiz) break;
    }
    check('السؤال ظهر عند الثانية 10', quiz, 'مفيش overlay');
    text = await bodyText(studentPage);
    check('نص السؤال ظاهر', /إيه رمز الصوديوم/.test(text), text.slice(0, 300));
    await studentPage.screenshot({ path: '/downloads/lesson-video-question.png', fullPage: false });

    // إجابة صح
    await studentPage.evaluate(() => {
      [...document.querySelectorAll('.video-quiz-opt')].find((node) => node.innerText.trim() === 'Na').click();
    });
    await s(1800);
    text = await bodyText(studentPage);
    check('الإجابة بتتقيّم وبتظهر صح', /إجابة صح/.test(text) && /من Natrium/.test(text), text.slice(0, 300));

    const answer = await prisma.lessonQuestionAnswer.findFirst({ where: { userId: student.id, questionId: questions[0].id } });
    check('الإجابة اتسجلت في القاعدة', Boolean(answer) && answer.isCorrect === true, answer ? String(answer.isCorrect) : 'مفيش');

    // كمّل الفيديو
    await studentPage.evaluate(() => {
      const button = [...document.querySelectorAll('button')].find((node) => node.innerText.includes('كمّل الفيديو'));
      button.click();
    });
    await s(800);
    check('الـ overlay اتقفل بعد المتابعة', await studentPage.evaluate(() => !document.querySelector('.video-quiz')));

    // ── إعادة التحميل: السؤال مابيظهرش تاني
    await studentPage.goto(lessonUrl, { waitUntil: 'networkidle2' });
    await s(900);
    const again = await studentPage.evaluate(() => {
      const video = document.querySelector('video');
      if (!video) return 'no-video';
      Object.defineProperty(video, 'currentTime', { value: 11, configurable: true });
      video.dispatchEvent(new Event('timeupdate'));
      return Boolean(document.querySelector('.video-quiz'));
    });
    await s(600);
    check('السؤال مابيظهرش تاني بعد الإجابة', again === false, String(again));
    check('مفيش إجابة مكررة في القاعدة', (await prisma.lessonQuestionAnswer.count({ where: { userId: student.id } })) === 1);

    await studentContext.close();
    await adminContext.close();

    console.log(`\n${pass} نجح · ${fail} فشل`);
    process.exitCode = fail ? 1 : 0;
  } catch (error) {
    console.log('✘ الاختبار وقع:', error.message, error.stack ? error.stack.split('\n').slice(0, 3).join(' | ') : '');
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (lesson) {
      await prisma.lessonQuestion.deleteMany({ where: { lessonId: lesson.id } }).catch(() => {});
      await prisma.lessonChapter.deleteMany({ where: { lessonId: lesson.id } }).catch(() => {});
      await prisma.lesson.deleteMany({ where: { id: lesson.id } }).catch(() => {});
    }
    if (student) await removeTestStudent(prisma, student.id).catch(() => {});
    if (admin) await prisma.user.deleteMany({ where: { id: admin.id } }).catch(() => {});
    await prisma.$disconnect();
  }
})();
