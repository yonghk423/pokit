export type MealPreferences = {
  budget?: { krw: number; basis: 'perPerson' | 'total'; people: number };
  travel?: { area: string; maxWalkMinutes?: number };
  likes?: string[];
  excludes?: string[];
};

export function mealPreferences(value: unknown): MealPreferences | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw Error('invalid_preferences');
  }
  const { budget, travel, likes, excludes } = value as MealPreferences;
  const integer = (n: number, max: number) =>
    Number.isInteger(n) && n > 0 && n <= max;
  const label = (s: string) =>
    typeof s === 'string' && !!s.trim() && s.length <= 80;
  for (const list of [likes, excludes]) {
    if (
      list !== undefined &&
      (!Array.isArray(list) || list.length > 12 || !list.every(label))
    ) throw Error('invalid_tastes');
  }
  if (
    budget !== undefined && (!budget || !integer(budget.krw, 100000000) ||
      !integer(budget.people, 100) ||
      !['perPerson', 'total'].includes(budget.basis))
  ) throw Error('invalid_budget');
  if (
    travel !== undefined && (!travel || !label(travel.area) ||
      (travel.maxWalkMinutes !== undefined &&
        !integer(travel.maxWalkMinutes, 120)))
  ) throw Error('invalid_travel');
  return {
    budget: budget &&
      { krw: budget.krw, basis: budget.basis, people: budget.people },
    travel: travel &&
      { area: travel.area, maxWalkMinutes: travel.maxWalkMinutes },
    likes,
    excludes,
  };
}
