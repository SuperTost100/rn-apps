import { PropsWithChildren, useEffect, useMemo, useState } from 'react';

import * as SplashScreen from 'expo-splash-screen';

import { SplashContext } from '../../core/contexts/SplashContext';

SplashScreen.preventAutoHideAsync().catch(() => {});

export function SplashProvider({ children }: PropsWithChildren) {
  const [isAppLoaded, setIsAppLoaded] = useState(false);
  const [isSplashLoaded, setIsSplashLoaded] = useState(false);

  useEffect(() => {
    if (isAppLoaded) {
      SplashScreen.hideAsync()
        .then(() => {
          setIsSplashLoaded(true);
        })
        .catch(console.warn);
    }
  }, [isAppLoaded]);

  const contextValue = useMemo(
    () => ({
      isAppLoaded,
      setIsAppLoaded,
      isSplashLoaded,
    }),
    [isAppLoaded, isSplashLoaded],
  );

  return (
    <SplashContext.Provider value={contextValue}>
      {children}
    </SplashContext.Provider>
  );
}
