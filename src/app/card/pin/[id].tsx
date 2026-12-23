import { useLocalSearchParams } from 'expo-router';

import { CardPin } from '@/screens/card-pin';

export default function CardPinRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CardPin cardId={id} />;
}
