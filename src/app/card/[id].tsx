import { useLocalSearchParams } from 'expo-router';

import { CardDetail } from '@/screens/card-detail';

export default function CardDetailRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CardDetail cardId={id} />;
}
