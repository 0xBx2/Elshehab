import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function sitemap() {
  const base = (process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');

  const staticPages = ['', '/courses', '/about', '/contact'].map((path) => ({
    url: `${base}${path}`,
    lastModified: new Date(),
    changeFrequency: path === '' ? 'weekly' : 'monthly',
    priority: path === '' ? 1 : 0.7,
  }));

  let coursePages = [];
  try {
    const courses = await prisma.course.findMany({
      where: { isPublished: true },
      select: { id: true, createdAt: true },
    });
    coursePages = courses.map((course) => ({
      url: `${base}/courses/${course.id}`,
      lastModified: course.createdAt,
      changeFrequency: 'monthly',
      priority: 0.6,
    }));
  } catch {
    coursePages = [];
  }

  return [...staticPages, ...coursePages];
}
