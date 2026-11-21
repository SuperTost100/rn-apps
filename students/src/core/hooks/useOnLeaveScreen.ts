import { useCallback, useEffect, useRef } from 'react';

import { useFocusEffect, useNavigation } from '@react-navigation/native';

/**
 * Runs `onLeave` when the user leaves the current screen, optionally checking
 * if the user spent at least `delay` ms in the screen
 */
export const useOnLeaveScreen = (
  /**
   * Callback
   */
  onLeave: () => void,
  /**
   * Don't fire the event if the user stayed in the page less than `delay` ms
   */
  delay = 2000,
) => {
  const { addListener } = useNavigation();
  const focusedAtRef = useRef<number | undefined>(undefined);
  const onLeaveRef = useRef(onLeave);
  onLeaveRef.current = onLeave;

  useFocusEffect(
    useCallback(() => {
      if (focusedAtRef.current === undefined) {
        focusedAtRef.current = Date.now();
      }
    }, []),
  );

  useEffect(() => {
    return addListener('beforeRemove', () => {
      if (
        !delay ||
        (focusedAtRef.current !== undefined &&
          Date.now() - focusedAtRef.current >= delay)
      ) {
        onLeaveRef.current();
        focusedAtRef.current = undefined;
      }
    });
  }, [addListener, delay]);
};
