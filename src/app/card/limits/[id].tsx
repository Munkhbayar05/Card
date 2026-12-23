import { useLocalSearchParams } from 'expo-router';

import { CardLimits } from '@/screens/card-limits';

export default function CardLimitsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CardLimits cardId={id} />;
}
