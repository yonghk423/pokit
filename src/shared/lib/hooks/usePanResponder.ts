import { useState } from 'react';
import { PanResponder, type PanResponderCallbacks } from 'react-native';

/** Keep one responder throughout an active drag. Its callbacks use the
 * component's refs to read live gesture state at event time. */
export function usePanResponder(handlers: PanResponderCallbacks) {
  const [responder] = useState(() => PanResponder.create(handlers));
  return responder;
}
