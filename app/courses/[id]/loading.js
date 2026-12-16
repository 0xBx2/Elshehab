import { SkeletonPage } from '@/components/Skeleton';

export default function CourseLoading() {
  return <SkeletonPage cards={3} panels={2} />;
}
