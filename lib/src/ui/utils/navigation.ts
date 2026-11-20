import { StackActions } from '@react-navigation/native';

type PoppableNavigation = {
  goBack(): void;
  dispatch?: (action: any) => void;
  getState?: () => { key?: string; type?: string; index?: number } | undefined;
};

/**
 * Pops one specific route from its own stack. Passing both `source` and
 * `target` makes StackRouter ignore repeated taps for the same route during
 * a transition instead of popping the screen behind it or bubbling out of a
 * nested stack.
 */
export const popScreen = (
  navigation: PoppableNavigation,
  routeKey?: string,
) => {
  const state = navigation.getState?.();
  if (routeKey && state?.type === 'stack' && state.key && navigation.dispatch) {
    navigation.dispatch({
      ...StackActions.pop(),
      source: routeKey,
      target: state.key,
    });
    return;
  }
  navigation.goBack();
};
