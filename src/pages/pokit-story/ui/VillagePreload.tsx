import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect,
  useMemo, useRef, useState, type ReactNode, type Dispatch, type SetStateAction,
} from 'react';
import { AppState, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDayPlanTabBridge } from '@pages/day-plan/model/dayPlanTabBridge';
import { canPreloadVillage, takeVillagePreload } from '../config/villageUsage';

export function useVillagePreload(home: boolean) {
  const [warming, setWarming] = useState(false);
  const stopped = useRef(false);
  const stop = useCallback(() => {
    stopped.current = true;
    setWarming(false);
  }, []);

  useEffect(() => {
    if (!home || stopped.current || !canPreloadVillage()) return;
    let expiry: ReturnType<typeof setTimeout> | undefined;
    const memory = AppState.addEventListener('memoryWarning', stop);
    const background = AppState.addEventListener('change', state => {
      if (state !== 'active') stop();
    });
    const start = setTimeout(() => {
      if (stopped.current || AppState.currentState !== 'active' || !takeVillagePreload()) return;
      setWarming(true);
      // Less than the web bridge's 16s initialization deadline.
      expiry = setTimeout(stop, 10_000);
    }, 1000);
    return () => {
      clearTimeout(start);
      clearTimeout(expiry);
      memory.remove();
      background.remove();
      setWarming(false);
    };
  }, [home, stop]);
  return { warming, stop };
}

type Surface = { content: ReactNode; visible: boolean; interactive: boolean; editing: boolean };
type Layer = {
  warming: boolean;
  stop: () => void;
  publish: Dispatch<SetStateAction<Surface | null>>;
};
const LayerContext = createContext<Layer | null>(null);

// iOS doesn't start the document in a detached tab. Keep only the preloaded
// WebView attached here, including when its route becomes focused.
export function VillagePreloadLayer({ warming, stop, children }: {
  warming: boolean;
  stop: () => void;
  children: ReactNode;
}) {
  const [surface, publish] = useState<Surface | null>(null);
  const value = useMemo(() => ({ warming, stop, publish }), [warming, stop]);
  const inset = useSafeAreaInsets();
  const { tabBarHeight } = useDayPlanTabBridge();
  return (
    <LayerContext.Provider value={value}>
      {children}
      {surface && <View
        testID="village-preload-surface"
        accessibilityElementsHidden={!surface.visible}
        pointerEvents={surface.visible && surface.interactive ? 'auto' : 'none'}
        style={{
          position: 'absolute', left: 0, right: 0, top: inset.top,
          bottom: surface.editing ? inset.bottom : tabBarHeight,
          opacity: surface.visible ? 1 : 0,
        }}
      >{surface.content}</View>}
    </LayerContext.Provider>
  );
}

export function usePreloadedVisit(focused: boolean, pending: boolean) {
  const layer = useContext(LayerContext);
  const [owner] = useState(() => layer?.warming && !focused && !pending ? layer : null);
  return owner;
}

export function VillageSurface({ layer, visible, interactive, editing, children }: {
  layer: Layer | null;
  visible: boolean;
  interactive: boolean;
  editing: boolean;
  children: ReactNode;
}) {
  const publish = layer?.publish;
  useLayoutEffect(() => {
    publish?.({ content: children, visible, interactive, editing });
  }, [children, visible, interactive, editing, publish]);
  useLayoutEffect(() => () => publish?.(null), [publish]);
  return layer ? null : children;
}
