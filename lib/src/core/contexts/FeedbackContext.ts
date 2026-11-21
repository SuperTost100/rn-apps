import { createContext, useContext } from 'react';

import { Feedback } from '../types/Feedback';

export type SetFeedback = (f: Feedback | null) => void;

type FeedbackContextProps = {
  feedback: Feedback | null;
  setFeedback: SetFeedback;
  isFeedbackVisible: boolean;
};

export const FeedbackContext = createContext<FeedbackContextProps | undefined>(
  undefined,
);

/** Stable setter context so consumers that only show snackbars don't re-render when one opens/closes */
export const FeedbackSetterContext = createContext<SetFeedback | undefined>(
  undefined,
);

export const useSetFeedback = (): SetFeedback => {
  const setter = useContext(FeedbackSetterContext);
  if (!setter)
    throw new Error('No FeedbackProvider found when calling useSetFeedback.');
  return setter;
};

export const useFeedbackContext = () => {
  const feedbackContext = useContext(FeedbackContext);
  if (!feedbackContext)
    throw new Error(
      'No FeedbackContext.Provider found when calling useFeedbackContext.',
    );
  return feedbackContext;
};
