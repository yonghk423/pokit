import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getLocalDateKey } from '@entities/day-plan/lib/localDateKey';

export const recommendationDay = getLocalDateKey;

export function useRecommendationDay() {
  const [day, setDay] = useState(() => recommendationDay());
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') setDay(recommendationDay());
    });
    return () => subscription.remove();
  }, []);
  return day;
}
