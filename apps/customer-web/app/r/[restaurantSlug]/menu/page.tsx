import { DinerMenuExperience } from '@/components/diner/DinerMenuExperience';

interface BrowseMenuPageProps {
  params: Promise<{
    restaurantSlug: string;
  }>;
}

export default async function BrowseMenuPage({ params }: BrowseMenuPageProps) {
  const { restaurantSlug } = await params;

  return (
    <DinerMenuExperience
      restaurantSlug={restaurantSlug}
      browseOnly
    />
  );
}
