import { GestureHandlerRootView } from 'react-native-gesture-handler';

import {
  ComponentProps,
  ComponentType,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, SafeAreaView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import {
  Header,
  HeaderBackButton,
  HeaderBackContext,
  Screen,
  getDefaultHeaderHeight,
  getHeaderTitle,
  useFrameSize,
  useHeaderHeight,
} from '@react-navigation/elements';
import { StackActions } from '@react-navigation/native';
import {
  DefaultRouterOptions,
  NavigationProp,
  ParamListBase,
  RouteProp,
  StackActionHelpers,
  StackNavigationState,
  StackRouter,
  createNavigatorFactory,
  useNavigationBuilder,
} from '@react-navigation/native';
import {
  NativeStackNavigationEventMap,
  NativeStackNavigationOptions,
  NativeStackNavigatorProps,
} from '@react-navigation/native-stack';
import Mapbox, { BackgroundLayer, Camera, MapView } from '@rnmapbox/maps';

import { IS_ANDROID, IS_IOS } from '../../../core/constants';
import { useDeviceOrientation } from '../../../core/hooks/useDeviceOrientation';
import { useKeyboardVisibile } from '../../../core/hooks/useKeyboardVisibile';
import { ActivityIndicator } from '../../../ui/components/ActivityIndicator';
import { useTextScale } from '../../../ui/hooks/useTextScale';
import { GlobalStyles } from '../../../ui/styles/GlobalStyles';
import { MapNavigatorContext } from '../contexts/MapNavigatorContext';

// Initialize Mapbox lazily when the map navigator module actually loads
Mapbox.setAccessToken(process.env.MAPBOX_TOKEN || 'no_token');

interface Insets {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
}

interface RouteProps {
  renderRoute: (...args: unknown[]) => ReactNode;
}

const Route = ({ renderRoute }: RouteProps) => {
  const headerHeight = useHeaderHeight();
  const keyboardVisible = useKeyboardVisibile();
  const tabBarHeight = useBottomTabBarHeight();
  return (
    <SafeAreaView
      style={{
        position: 'absolute',
        top: headerHeight,
        bottom: IS_ANDROID && keyboardVisible ? 0 : tabBarHeight,
        left: 0,
        right: 0,
      }}
      pointerEvents="box-none"
    >
      {renderRoute()}
    </SafeAreaView>
  );
};

const IOSBackChevron = ({ tintColor }: { tintColor: string | undefined }) => (
  <View
    style={{
      marginLeft: 8,
      marginRight: 6,
      marginTop: 3,
      justifyContent: 'center',
      alignItems: 'center',
    }}
  >
    <Svg width="12" height="19" viewBox="0 0 11 21" fill="none">
      <Path
        d="M10.5 1.5L1.5 10.5L10.5 19.5"
        stroke={tintColor ?? '#007AFF'}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  </View>
);

const MapNavigator = ({
  initialRouteName,
  children,
  screenOptions,
}: NativeStackNavigatorProps) => {
  const { t } = useTranslation();
  const { state, navigation, descriptors, NavigationContent } =
    useNavigationBuilder<
      StackNavigationState<ParamListBase>,
      DefaultRouterOptions,
      StackActionHelpers<any>,
      MapNavigationOptions,
      NativeStackNavigationEventMap
    >(StackRouter, {
      children,
      screenOptions,
      initialRouteName,
    });
  const mapRef = useRef<MapView>(null);
  const cameraRef = useRef<Camera>(null);
  const currentRoute = descriptors[state.routes[state.index].key];
  const mapDefaultOptions = currentRoute.options?.mapDefaultOptions ?? {};
  const mapOptions = currentRoute.options?.mapOptions ?? {};
  const cameraOptions = useMemo(
    () => ({
      ...(mapDefaultOptions?.camera ?? {}),
      ...(mapOptions?.camera ?? {}),
    }),
    [mapDefaultOptions?.camera, mapOptions?.camera],
  );
  const previousKey = state.routes[state.index - 1]?.key;
  const previousDescriptor = previousKey ? descriptors[previousKey] : undefined;
  const parentHeaderBack = useContext(HeaderBackContext);
  const { isLarge } = useTextScale();

  const headerBack = useMemo(
    () =>
      previousDescriptor
        ? {
            title: getHeaderTitle(
              previousDescriptor.options,
              previousDescriptor.route.name,
            ),
          }
        : parentHeaderBack,
    [previousDescriptor, parentHeaderBack],
  );
  const canGoBack = headerBack !== undefined;
  const title = getHeaderTitle(
    currentRoute.options,
    state.routes[state.index].name,
  );
  const orientation = useDeviceOrientation();
  const prevOrientation = useRef(orientation);
  const [rotating, setRotating] = useState(false);
  const MapDefaultContent = currentRoute.options?.mapDefaultContent;
  const MapContent = currentRoute.options?.mapContent;
  const [selectedId, setSelectedId] = useState<string>('');

  useEffect(() => {
    if (prevOrientation.current === orientation) return;
    prevOrientation.current = orientation;
    if (IS_IOS) {
      setRotating(true);
      const timer = setTimeout(() => {
        setRotating(false);
      }, 450);
      return () => clearTimeout(timer);
    }
  }, [orientation]);

  useEffect(() => {
    if (
      !IS_IOS ||
      !cameraRef.current ||
      Object.keys(cameraOptions).length === 0
    ) {
      return;
    }

    const frame = requestAnimationFrame(() =>
      cameraRef.current?.setCamera(cameraOptions),
    );

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [cameraOptions]);

  const poppedParentForRoute = useRef<string | null>(null);
  const currentRouteKey = currentRoute.route.key;
  useEffect(() => {
    poppedParentForRoute.current = null;
  }, [currentRouteKey]);

  const handleBackPress = () => {
    if (state.index > 0) {
      navigation.dispatch({
        ...StackActions.pop(),
        source: currentRouteKey,
        target: state.key,
      });
      return;
    }
    if (poppedParentForRoute.current === currentRouteKey) return;
    poppedParentForRoute.current = currentRouteKey;
    navigation.goBack();
  };

  useEffect(
    () =>
      // reaped from @react-navigation/native-stack/src/navigators/createNativeStackNavigator
      // @ts-expect-error: there may not be a tab navigator in parent
      navigation?.addListener?.('tabPress', e => {
        const isFocused = navigation.isFocused();
        requestAnimationFrame(() => {
          if (state.index > 0 && isFocused && !e.defaultPrevented) {
            navigation.dispatch({
              ...StackActions.popToTop(),
              target: state.key,
            });
          }
        });
      }),
    [navigation, state.index, state.key],
  );

  const {
    header,
    headerShown,
    headerTintColor,
    headerLeft,
    headerRight,
    headerTitle,
    headerTitleAlign,
    headerTitleStyle,
    headerStyle,
    headerShadowVisible,
    headerTransparent,
    headerBackground,
    headerBackTitle,
    headerBackTitleStyle,
    headerBackVisible,
  } = currentRoute.options;

  const frame = useFrameSize(s => s, true);
  const insets = useSafeAreaInsets();
  const hdrHeight = getDefaultHeaderHeight(frame, false, insets.top);
  const headerStyleFixtures = Platform.select({
    ios: {
      transform: [{ translateY: -3 }],
    },
    android: {
      height: hdrHeight - 8,
    },
  });

  const headerBackValue = useMemo(
    () =>
      headerBack
        ? 'href' in headerBack
          ? headerBack
          : { ...headerBack, href: '' }
        : undefined,
    [headerBack],
  );
  const mapContextValue = useMemo(
    () => ({ mapRef, cameraRef, selectedId, setSelectedId }),
    [selectedId],
  );

  return (
    <NavigationContent>
      <GestureHandlerRootView style={GlobalStyles.grow}>
        <BottomSheetModalProvider>
          <Screen
            focused={true}
            navigation={currentRoute.navigation}
            route={currentRoute.route}
            headerShown={headerShown}
            headerTransparent={headerTransparent}
            header={
              header !== undefined ? (
                header({
                  back: headerBackValue,
                  options: currentRoute.options,
                  route: currentRoute.route,
                  navigation: currentRoute.navigation,
                })
              ) : (
                <Header
                  title={title}
                  headerTintColor={headerTintColor}
                  headerLeft={
                    headerBackVisible !== false
                      ? typeof headerLeft === 'function'
                        ? ({ tintColor }) =>
                            headerLeft({
                              tintColor,
                              canGoBack,
                              label: headerBackTitle,
                            })
                        : headerLeft === undefined && canGoBack
                          ? ({ tintColor }) =>
                              IS_IOS ? (
                                <HeaderBackButton
                                  tintColor={tintColor}
                                  backImage={() => (
                                    <IOSBackChevron tintColor={tintColor} />
                                  )}
                                  onPress={handleBackPress}
                                  accessibilityLabel={t('common.goBack')}
                                  label={
                                    headerBackTitle ??
                                    previousDescriptor?.options.title
                                  }
                                  displayMode={
                                    IS_IOS && headerBackVisible
                                      ? 'default'
                                      : 'minimal'
                                  }
                                  labelStyle={headerBackTitleStyle}
                                />
                              ) : (
                                <HeaderBackButton
                                  tintColor={tintColor}
                                  onPress={handleBackPress}
                                  accessibilityLabel={t('common.goBack')}
                                  label={
                                    headerBackTitle ??
                                    previousDescriptor?.options.title
                                  }
                                  displayMode={
                                    IS_IOS && headerBackVisible
                                      ? 'default'
                                      : 'minimal'
                                  }
                                  labelStyle={headerBackTitleStyle}
                                />
                              )
                          : headerLeft
                      : undefined
                  }
                  headerRight={
                    typeof headerRight === 'function'
                      ? ({ tintColor }) => headerRight({ tintColor, canGoBack })
                      : headerRight
                  }
                  headerTitle={
                    typeof headerTitle === 'function'
                      ? ({ children: titleChildren, tintColor }) =>
                          headerTitle({ children: titleChildren, tintColor })
                      : headerTitle
                  }
                  headerTitleAlign={headerTitleAlign}
                  headerTitleStyle={headerTitleStyle}
                  headerTransparent={headerTransparent}
                  headerShadowVisible={headerShadowVisible}
                  headerBackground={headerBackground}
                  headerStyle={[headerStyle, headerStyleFixtures]}
                  headerBackgroundContainerStyle={Platform.select({
                    android: {
                      boxShadow: '0 0 8px 3px #0003',
                    },
                  })}
                />
              )
            }
          >
            <HeaderBackContext.Provider value={headerBackValue}>
              {/* The map is visual only, so screen readers skip it */}
              <View
                style={[GlobalStyles.grow, rotating && { opacity: 0 }]}
                accessibilityElementsHidden={true}
                importantForAccessibility="no-hide-descendants"
              >
                <MapView
                  onPress={() => {
                    if (isLarge) {
                      setSelectedId('');
                    }
                  }}
                  ref={mapRef}
                  style={GlobalStyles.grow}
                  {...mapDefaultOptions}
                  {...mapOptions}
                >
                  <BackgroundLayer id="background" />
                  <Camera ref={cameraRef} {...cameraOptions} />
                  {MapDefaultContent && <MapDefaultContent />}
                  {MapContent && <MapContent />}
                </MapView>
              </View>

              <MapNavigatorContext.Provider value={mapContextValue}>
                {!rotating ? (
                  <Route renderRoute={currentRoute.render} />
                ) : (
                  <View
                    style={[
                      StyleSheet.absoluteFill,
                      { alignItems: 'center', justifyContent: 'center' },
                    ]}
                  >
                    <ActivityIndicator />
                  </View>
                )}
              </MapNavigatorContext.Provider>
            </HeaderBackContext.Provider>
          </Screen>
        </BottomSheetModalProvider>
      </GestureHandlerRootView>
    </NavigationContent>
  );
};

type MapViewProps = ComponentProps<typeof MapView>;

type MapOptions = Partial<
  Omit<MapViewProps, 'children'> & {
    camera: Partial<Parameters<typeof Camera>[0]>;
    insets?: Insets;
  }
>;
export type MapNavigationOptions = NativeStackNavigationOptions & {
  mapOptions?: MapOptions;
  mapDefaultOptions?: MapOptions;
  mapContent?: ComponentType;
  mapDefaultContent?: ComponentType;
};

export const createMapNavigator = createNavigatorFactory(MapNavigator);

export type MapNavigationProp<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = NavigationProp<
  ParamList,
  RouteName,
  NavigatorID,
  StackNavigationState<ParamList>,
  MapNavigationOptions,
  NativeStackNavigationEventMap
> &
  StackActionHelpers<ParamList>;

export type MapScreenProps<
  ParamList extends ParamListBase,
  RouteName extends keyof ParamList = string,
  NavigatorID extends string | undefined = undefined,
> = {
  navigation: MapNavigationProp<ParamList, RouteName, NavigatorID>;
  route: RouteProp<ParamList, RouteName>;
};
