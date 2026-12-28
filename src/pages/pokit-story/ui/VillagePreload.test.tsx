import { AppState, View } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useVillagePreload } from './VillagePreload';

const mockTake = jest.fn();
const mockCan = jest.fn();
jest.mock('../config/villageUsage', () => ({
  canPreloadVillage: () => mockCan(),
  takeVillagePreload: () => mockTake(),
}));
jest.mock('@pages/day-plan/model/dayPlanTabBridge', () => ({}));
jest.mock('react-native-safe-area-context', () => ({}));

const warming = () => tree.root.findAllByType(View).length === 1;
let tree: ReactTestRenderer;
const events = new Map<string, (value?: string) => void>();
const previous = AppState.currentState;

function Probe({ home }: { home: boolean }) {
  const preload = useVillagePreload(home);
  return preload.warming ? <View /> : null;
}
function mount(home = true) {
  act(() => { tree = create(<Probe home={home} />); });
}
function wait(ms: number) {
  act(() => jest.advanceTimersByTime(ms));
}

beforeEach(() => {
  jest.useFakeTimers();
  mockTake.mockReset().mockReturnValue(true);
  mockCan.mockReset().mockReturnValue(true);
  AppState.currentState = 'active';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((type, fn) => {
    events.set(type, fn as (value?: string) => void);
    return { remove: () => { events.delete(type); } };
  });
});

afterEach(() => {
  act(() => tree.unmount());
  expect(events.size).toBe(0);
  AppState.currentState = previous;
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('leaves new and infrequent readers lazy without scheduling work', () => {
  mockCan.mockReturnValue(false);
  mount();
  wait(3000);
  expect(warming()).toBe(false);
  expect(events.size).toBe(0);
  expect(mockTake).not.toHaveBeenCalled();
});

test('a successful attempt lasts at most ten seconds and never restarts on re-entry', () => {
  mount();
  wait(999);
  expect(warming()).toBe(false);
  wait(1);
  expect(warming()).toBe(true);
  wait(9999);
  expect(warming()).toBe(true);
  wait(1);
  expect(warming()).toBe(false);
  act(() => tree.update(<Probe home={false} />));
  act(() => tree.update(<Probe home />));
  wait(2000);
  expect(mockTake).toHaveBeenCalledTimes(1);
});

test.each(['change', 'memoryWarning'])('cancels on %s even before the timer', event => {
  mount();
  act(() => events.get(event)?.('background'));
  wait(1200);
  expect(mockTake).not.toHaveBeenCalled();
  expect(warming()).toBe(false);
});

test.each(['change', 'memoryWarning'])('drops a hidden document on %s', event => {
  mount();
  wait(1200);
  expect(warming()).toBe(true);
  act(() => events.get(event)?.('background'));
  expect(warming()).toBe(false);
});

test('leaving the home route cancels pending work', () => {
  mount();
  wait(500);
  act(() => tree.update(<Probe home={false} />));
  wait(2000);
  expect(mockTake).not.toHaveBeenCalled();
  expect(warming()).toBe(false);
});
