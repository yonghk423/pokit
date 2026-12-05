import { createContext, useContext } from 'react';

/** Image decoders notify only the hidden widget renderer; normal app calendars do no extra work. */
export const CalendarWidgetRenderReadyContext = createContext<(() => void) | undefined>(undefined);
export const useCalendarWidgetImageReady = () => useContext(CalendarWidgetRenderReadyContext);

/** Keep a deletion capture from replacing already visible photos with loading placeholders. */
export const CalendarWidgetTrackPhotoContext = createContext<(() => () => void) | undefined>(undefined);
export const useCalendarWidgetTrackPhoto = () => useContext(CalendarWidgetTrackPhotoContext);
