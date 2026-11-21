import { useTranslation } from 'react-i18next';

import { TopTabBar } from '@polito/lib/ui';
import {
  MaterialTopTabBarProps,
  createMaterialTopTabNavigator,
} from '@react-navigation/material-top-tabs';
import { ParamListBase } from '@react-navigation/native';

import { Offerings } from '../screens/Offerings';

interface OfferingTabsParamList extends ParamListBase {
  OfferingBachelorScreen: undefined;
  OfferingMasterScreen: undefined;
}

const TopTabs = createMaterialTopTabNavigator<OfferingTabsParamList>();
const TOP_TAB_SCREEN_OPTIONS = { lazy: true } as const;
const renderTopTabBar = (props: MaterialTopTabBarProps) => (
  <TopTabBar {...props} />
);

const OfferingBachelorScreen = () => <Offerings type="bachelor" />;
const OfferingMasterScreen = () => <Offerings type="master" />;

export const OfferingTopTabsNavigator = () => {
  const { t } = useTranslation();

  return (
    <TopTabs.Navigator
      tabBar={renderTopTabBar}
      screenOptions={TOP_TAB_SCREEN_OPTIONS}
    >
      <TopTabs.Screen
        name="OfferingBachelorScreen"
        component={OfferingBachelorScreen}
        options={{ title: t('serviceInfo.catalogue.bachelor') }}
      />
      <TopTabs.Screen
        name="OfferingMasterScreen"
        component={OfferingMasterScreen}
        options={{ title: t('serviceInfo.catalogue.master') }}
      />
    </TopTabs.Navigator>
  );
};
