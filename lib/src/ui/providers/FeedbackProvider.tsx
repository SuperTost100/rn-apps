import {
  PropsWithChildren,
  useCallback,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  FeedbackContext,
  FeedbackSetterContext,
} from '../../core/contexts/FeedbackContext';
import { Feedback } from '../../core/types/Feedback';
import { Snackbar } from '../../ui/components/Snackbar';

export const FeedbackProvider = ({ children }: PropsWithChildren) => {
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [isSnackbarVisible, setIsSnackbarVisible] = useState(false);
  const feedbackRef = useRef(feedback);
  const visibleRef = useRef(isSnackbarVisible);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  feedbackRef.current = feedback;
  visibleRef.current = isSnackbarVisible;

  const setNextFeedback = useCallback((nextFeedback: Feedback | null) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const currentFeedback = feedbackRef.current;
    if (
      visibleRef.current &&
      currentFeedback &&
      nextFeedback?.id &&
      nextFeedback.id === currentFeedback.id
    ) {
      setFeedback({
        ...currentFeedback,
        ...nextFeedback,
      });
      return;
    }
    if (visibleRef.current) {
      // A snackbar is already visible, so we need to hide it and then show the new one
      setIsSnackbarVisible(false);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (nextFeedback === null) {
          setFeedback(null);
        } else {
          setFeedback({
            isPersistent: false,
            isError: false,
            ...nextFeedback,
          });
          setIsSnackbarVisible(true);
        }
      }, Snackbar.ANIMATION);
    } else {
      if (nextFeedback === null) {
        setFeedback(null);
      } else {
        setFeedback({
          isPersistent: false,
          isError: false,
          ...nextFeedback,
        });
        setIsSnackbarVisible(true);
      }
    }
  }, []);

  const handleDismiss = useCallback(() => {
    setIsSnackbarVisible(false);
  }, []);

  const contextValue = useMemo(
    () => ({
      feedback,
      setFeedback: setNextFeedback,
      isFeedbackVisible: isSnackbarVisible,
    }),
    [feedback, setNextFeedback, isSnackbarVisible],
  );

  return (
    <FeedbackSetterContext.Provider value={setNextFeedback}>
      <FeedbackContext.Provider value={contextValue}>
        {children}
        {feedback && (
          <Snackbar
            {...feedback}
            visible={isSnackbarVisible}
            onDismiss={handleDismiss}
          />
        )}
      </FeedbackContext.Provider>
    </FeedbackSetterContext.Provider>
  );
};
