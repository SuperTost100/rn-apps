import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  useAccessibility,
  useApiContext,
  useQuietQueryErrors,
  useUpdatePreference,
} from '@polito/lib/core';
import {
  PlacesNavigator,
  useGetCurrentCampus,
  useGetSites,
} from '@polito/lib/features/places';
import {
  OutlineIcon,
  OutlineIconName,
  Text,
  Theme,
  UnreadBadge,
  setAppTabBarStyle,
  tabBarStyle,
  useInnerTitleOptions,
  useStylesheet,
  useTabRootHeaderOptions,
  useTextScale,
  useTheme,
} from '@polito/lib/ui';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import { UnreadMessagesModal } from '~/features/user/screens/UnreadMessagesModal';

import { AgendaNavigator } from '../../features/agenda/components/AgendaNavigator';
import { ServicesNavigator } from '../../features/services/components/ServicesNavigator';
import { TeachingNavigator } from '../../features/teaching/components/TeachingNavigator';
import { UserNavigator } from '../../features/user/components/UserNavigator';
import { useDownloadsContext } from '../contexts/DownloadsContext';
import { useInitFirebaseMessaging } from '../hooks/messaging';
import { useInbox } from '../hooks/useInbox';
import { useModalManager } from '../hooks/useModalManager';
import { useNotifications } from '../hooks/useNotifications';
import { useSyncCoursesAppearance } from '../hooks/useSyncCoursesAppearance';
import { useGetStudent } from '../queries/studentHooks';
import { OnboardingModal } from '../screens/OnboardingModal';
import { RootParamList } from '../types/navigation';
import { AppPreferences } from '../types/preferences';
import { TabBarButton } from './TabBarButton';

const TabNavigator = createBottomTabNavigator<RootParamList>();
const androidTabBarHeight = 60;
// Room for the label at its 14 px cap under the 20 px icon
const androidLargeTextTabBarHeight = 64;
// Explicit height on iOS keeps the active pill and below-icon label
// uncramped on iPhone and in iPad landscape (where UIKit otherwise shrinks
// the bar or places labels beside the icon, overlapping the badge)
const iosTabBarHeight = 58;
const iosLargeTextTabBarHeight = 62;

// The label grows with the text size up to 14 px, as in the mockup, and
// never hides. At 14 px the longest labels (Teaching, Didattica) are 66 px
// wide. A tab is 72 dp wide on a 360 dp phone, but its button pads 5 px on
// each side, so the label takes that padding back. The active tab's label
// is bold, so the selection never rests on colour alone.
const TabLabel = ({
  focused,
  color,
  children,
}: {
  focused: boolean;
  color: string;
  children: string;
}) => (
  <Text
    variant="tabLabel"
    maxFontSize={14}
    numberOfLines={1}
    weight={focused ? 'bold' : undefined}
    style={[tabBarStyles.label, { color }]}
  >
    {children}
  </Text>
);

/**
 * The tab icon: an outline glyph with a pill behind it on the active tab,
 * and the unread count on its corner
 */
const TabIcon = ({
  name,
  focused,
  color,
  unread,
}: {
  name: OutlineIconName;
  focused: boolean;
  color: string;
  unread?: number;
}) => {
  const { colors } = useTheme();
  const { isLargest } = useTextScale();
  return (
    <View
      style={[
        tabBarStyles.pill,
        isLargest && tabBarStyles.narrowPill,
        focused && { backgroundColor: colors.tabIndicator },
      ]}
    >
      <OutlineIcon name={name} color={color} />
      {!!unread && (
        <View
          style={[
            tabBarStyles.badge,
            isLargest && tabBarStyles.narrowBadge,
            { borderColor: colors.tabBarBackground },
          ]}
        >
          <UnreadBadge text={unread} />
        </View>
      )}
    </View>
  );
};

const tabBarStyles = StyleSheet.create({
  label: { marginHorizontal: -5 },
  pill: {
    width: 56,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  narrowPill: { width: 48 },
  badge: {
    position: 'absolute',
    top: -6,
    left: 32,
    borderWidth: 2,
    borderRadius: 999,
  },
  narrowBadge: { left: 28 },
});

const TabBarBackground = () => {
  const styles = useStylesheet(createStyles);
  return <View style={styles.tabBarBackground} />;
};

const PlacesTabScreen = () => {
  const root = useTabRootHeaderOptions();
  const inner = useInnerTitleOptions();
  const headerOptions = useMemo(() => ({ root, inner }), [root, inner]);
  return (
    <PlacesNavigator
      unreadMessagesModal={UnreadMessagesModal}
      headerOptions={headerOptions}
    />
  );
};

const TeachingTabIcon = ({
  focused,
  color,
}: {
  focused: boolean;
  color: string;
}) => {
  const inbox = useInbox();
  return (
    <TabIcon
      name="book"
      focused={focused}
      color={color}
      unread={inbox.counts.all || undefined}
    />
  );
};

const ServicesTabIcon = ({
  focused,
  color,
}: {
  focused: boolean;
  color: string;
}) => {
  const { getUnreadsCount } = useNotifications();
  return (
    <TabIcon
      name="grid"
      focused={focused}
      color={color}
      unread={getUnreadsCount(['services', 'tickets'])}
    />
  );
};

const renderAgendaIcon = ({
  focused,
  color,
}: {
  focused: boolean;
  color: string;
}) => <TabIcon name="calendar" focused={focused} color={color} />;

const renderPlacesIcon = ({
  focused,
  color,
}: {
  focused: boolean;
  color: string;
}) => <TabIcon name="compass" focused={focused} color={color} />;

const renderProfileIcon = ({
  focused,
  color,
}: {
  focused: boolean;
  color: string;
}) => <TabIcon name="user" focused={focused} color={color} />;

const renderTeachingIcon = ({
  focused,
  color,
}: {
  focused: boolean;
  color: string;
}) => <TeachingTabIcon focused={focused} color={color} />;

const renderServicesIcon = ({
  focused,
  color,
}: {
  focused: boolean;
  color: string;
}) => <ServicesTabIcon focused={focused} color={color} />;

const INSTANT_ANIMATION = {
  animation: 'timing' as const,
  config: { duration: 0 },
};

const TAB_BAR_VISIBILITY_ANIMATION_CONFIG = {
  show: INSTANT_ANIMATION,
  hide: INSTANT_ANIMATION,
};

/**
 * Background root effects and onboarding modal, isolated from RootNavigator so
 * download progress, student/site fetches, and modal state never re-render the
 * 5 bottom tabs.
 */
const RootEffects = ({
  versionModalIsOpen,
}: {
  versionModalIsOpen?: boolean;
}) => {
  const { username } = useApiContext();
  const { syncLocalFilesToDb } = useDownloadsContext();
  const studentQuery = useGetStudent();
  const { data: student } = studentQuery;
  const updatePreference = useUpdatePreference<AppPreferences>();
  const hasSyncedFiles = useRef(false);
  const campus = useGetCurrentCampus();
  const sitesQuery = useGetSites();
  const { data: sites } = sitesQuery;
  const { isOnboardingVisible, closeOnboarding } =
    useModalManager(versionModalIsOpen);
  // Background readers: the screens that show these say when they fail
  useQuietQueryErrors([sitesQuery, studentQuery]);

  useInitFirebaseMessaging();
  useSyncCoursesAppearance();

  useEffect(() => {
    if (username && !hasSyncedFiles.current) {
      hasSyncedFiles.current = true;
      // Defer disk scan slightly so cold-start rendering finishes first
      const timer = setTimeout(() => {
        syncLocalFilesToDb().catch(() => {});
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [username, syncLocalFilesToDb]);

  useEffect(() => {
    if (student && !campus && sites?.data?.length) {
      updatePreference('campusId', sites?.data[0].id);
    }
  }, [campus, sites?.data, student, updatePreference]);

  return (
    <OnboardingModal visible={isOnboardingVisible} onClose={closeOnboarding} />
  );
};

export const RootNavigator = ({
  versionModalIsOpen,
}: {
  versionModalIsOpen?: boolean;
}) => {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const styles = useStylesheet(createStyles);
  const { isLarge } = useTextScale();

  const tabBarHeightStyle = useMemo(
    () => ({
      height:
        (Platform.OS === 'android'
          ? isLarge
            ? androidLargeTextTabBarHeight
            : androidTabBarHeight
          : isLarge
            ? iosLargeTextTabBarHeight
            : iosTabBarHeight) + bottom,
    }),
    [bottom, isLarge],
  );

  const appTabBarStyle = useMemo(
    () => [styles.tabBarStyle, tabBarHeightStyle],
    [styles.tabBarStyle, tabBarHeightStyle],
  );
  // Screens that hide the bar and show it again restore this style
  useEffect(() => setAppTabBarStyle(appTabBarStyle), [appTabBarStyle]);

  const screenOptions = useMemo(
    () => ({
      tabBarLabel: TabLabel,
      tabBarLabelPosition: 'below-icon' as const,
      headerShown: false,
      tabBarHideOnKeyboard: true,
      tabBarVisibilityAnimationConfig: TAB_BAR_VISIBILITY_ANIMATION_CONFIG,
      tabBarStyle: appTabBarStyle,
      tabBarBackground: TabBarBackground,
      tabBarItemStyle: styles.tabBarItemStyle,
      tabBarActiveTintColor: colors.tabBar,
      tabBarInactiveTintColor: colors.tabBarInactive,
      tabBarButton: TabBarButton,
    }),
    [
      appTabBarStyle,
      styles.tabBarItemStyle,
      colors.tabBar,
      colors.tabBarInactive,
    ],
  );

  // Screen readers hear the unread count with the tab name
  const { getBadgeAccessibilityLabel } = useAccessibility();
  const inbox = useInbox();
  const { getUnreadsCount } = useNotifications();
  const teachingAccessibilityLabel = getBadgeAccessibilityLabel(
    inbox.counts.all,
    t('teachingScreen.title'),
  );
  const servicesAccessibilityLabel = getBadgeAccessibilityLabel(
    getUnreadsCount(['services', 'tickets']) ?? 0,
    t('common.services'),
  );

  const teachingOptions = useMemo(
    () => ({
      title: t('teachingScreen.title'),
      tabBarAccessibilityLabel: teachingAccessibilityLabel,
      tabBarIcon: renderTeachingIcon,
    }),
    [t, teachingAccessibilityLabel],
  );
  const agendaOptions = useMemo(
    () => ({
      title: t('agendaScreen.title'),
      tabBarAccessibilityLabel: t('agendaScreen.title'),
      tabBarIcon: renderAgendaIcon,
    }),
    [t],
  );
  const placesOptions = useMemo(
    () => ({
      title: t('placesScreen.title'),
      tabBarAccessibilityLabel: t('placesScreen.title'),
      tabBarIcon: renderPlacesIcon,
    }),
    [t],
  );
  const servicesOptions = useMemo(
    () => ({
      title: t('common.services'),
      tabBarAccessibilityLabel: servicesAccessibilityLabel,
      tabBarIcon: renderServicesIcon,
    }),
    [t, servicesAccessibilityLabel],
  );
  const profileOptions = useMemo(
    () => ({
      title: t('profileScreen.title'),
      tabBarAccessibilityLabel: t('profileScreen.title'),
      tabBarIcon: renderProfileIcon,
    }),
    [t],
  );

  return (
    <>
      <TabNavigator.Navigator
        backBehavior="history"
        screenOptions={screenOptions}
      >
        <TabNavigator.Screen
          name="TeachingTab"
          component={TeachingNavigator}
          options={teachingOptions}
        />
        <TabNavigator.Screen
          name="AgendaTab"
          component={AgendaNavigator}
          options={agendaOptions}
        />
        <TabNavigator.Screen
          name="PlacesTab"
          component={PlacesTabScreen}
          options={placesOptions}
        />
        <TabNavigator.Screen
          name="ServicesTab"
          component={ServicesNavigator}
          options={servicesOptions}
        />
        <TabNavigator.Screen
          name="ProfileTab"
          component={UserNavigator}
          options={profileOptions}
        />
      </TabNavigator.Navigator>
      <RootEffects versionModalIsOpen={versionModalIsOpen} />
    </>
  );
};

const createStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    tabBarStyle: {
      ...tabBarStyle,
      position: 'absolute',
      borderTopColor: colors.divider,
    },
    // Solid, not translucent: the bar is white (the surface in dark)
    tabBarBackground: {
      flex: 1,
      backgroundColor: colors.tabBarBackground,
    },
    tabBarItemStyle: {
      paddingVertical: 3,
    },
  });
