import { DinerMenuExperience } from '@/components/diner/DinerMenuExperience';

interface DinerTablePageProps {
  params: Promise<{
    restaurantSlug: string;
    signedToken: string;
  }>;
}

export default async function DinerTablePage({ params }: DinerTablePageProps) {
  const { restaurantSlug, signedToken } = await params;

  return (
    <DinerMenuExperience
      restaurantSlug={restaurantSlug}
      signedToken={signedToken}
    />
  );
}
