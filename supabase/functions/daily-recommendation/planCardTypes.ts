// Each action contributes these fields, in order, to the same calendar card.
export const planFields = {
  date: ['outing', 'meal'], work: ['workspace', 'meal'], meeting: ['meeting_place', 'meal'],
  fixed_meeting: ['meeting_place', 'hours', 'meal'], fixed_work: ['workspace', 'hours', 'meal'],
  lunch_meeting: ['meal'], remote: ['connection', 'next_step'], task: ['next_step'],
  cinema_date: ['film', 'screening', 'meal'], performance_date: ['event_schedule', 'admission', 'meal'],
  cinema: ['film', 'screening'], streaming: ['film'], meal: ['meal'], coffee: ['cafe'],
  exercise: ['facility', 'hours'], running: ['route'], hiking: ['route', 'weather', 'sunrise', 'sunset'],
  race_entry: ['registration', 'event_schedule'], race_participation: ['event_schedule', 'assembly', 'start_time'],
  spectating: ['event_schedule', 'admission'], pickup: ['pickup_location', 'pickup_time', 'access'],
  performance: ['event_schedule', 'admission'], booking: ['booking_window', 'booking_page'],
  cancellation: ['cancellation'], travel: ['departure', 'arrival', 'transit'],
  exam: ['check_in', 'venue', 'notice'], interview: ['check_in', 'venue', 'notice'],
  appointment: ['venue', 'hours', 'booking_page'], errand: ['service', 'notice'],
  birthday: ['gift', 'meal'], anniversary: ['gift', 'meal'], clarify: ['candidate'],
  follow_up: ['next_step'],
} as const;
export type PlanAction = keyof typeof planFields;
export type PlanField = (typeof planFields)[PlanAction][number] | 'constraint' | 'saved_link';
export const planVenueFields = new Set<PlanField>(['workspace', 'meeting_place', 'cafe', 'meal', 'facility', 'outing', 'venue', 'pickup_location']);
export type PlanItem = { field: PlanField; name: string; detail: string; url: string | null; source?: { name: string; url: string }; missing?: boolean };
export type PlanCard = { items: PlanItem[]; question: string; needsArea?: boolean; workspaceFallback?: boolean; mealFallback?: boolean };
export type PlanInput = { title: string; date: string; time: string; location?: string; savedUrl?: string; clarification?: string };
