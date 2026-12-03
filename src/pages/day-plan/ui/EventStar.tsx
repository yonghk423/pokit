import Svg, { Path } from 'react-native-svg';

const eventStarPastels = ['#F4BACB', '#FFD49D', '#F5E699', '#ADE1CA', '#B3DAF5', '#D8C9F3'];

export function randomEventStarPastel() {
  return eventStarPastels[Math.floor(Math.random() * eventStarPastels.length)];
}

function eventStarColor(id: string) {
  // The event ID already contains a random suffix and stays the same when edited.
  let hash = 0;
  for (const letter of id) hash = Math.imul(hash, 31) + letter.charCodeAt(0) | 0;
  return eventStarPastels[(hash >>> 0) % eventStarPastels.length];
}

export function EventStar({ eventId, ink, important, size = 22 }: { eventId?: string; ink: string; important: boolean; size?: number }) {
  return <Svg accessible={false} width={size} height={size} viewBox="0 0 24 24">
    <Path d="M12 2.8 14.8 8.6 21.2 9.5 16.6 14 17.7 20.4 12 17.4 6.3 20.4 7.4 14 2.8 9.5 9.2 8.6Z"
      fill={important ? (eventId ? eventStarColor(eventId) : ink) : 'none'}
      stroke={ink} strokeWidth={1.25} strokeLinejoin="round" />
  </Svg>;
}
