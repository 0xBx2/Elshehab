import { SkeletonPage } from '@/components/Skeleton';

export default function DashboardLoading() {
  return <SkeletonPage cards={3} panels={2} />;
}
