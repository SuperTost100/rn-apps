import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { usePreferencesContext } from '@polito/lib/core';
import { useAccessibility } from '@polito/lib/core';
import {
  BottomBarSpacer,
  ListItem,
  OutlineIcon,
  OverviewList,
  RefreshControl,
  Section,
  StatusChip,
  Theme,
  useStylesheet,
  useTheme,
} from '@polito/lib/ui';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { AppPreferences } from '~/core/types/preferences';

import { useGetGuides } from '../../../core/queries/studentHooks';
import { ServiceStackParamList } from '../../services/components/ServicesNavigator';

type Props = NativeStackScreenProps<ServiceStackParamList, 'Guides'>;

export const GuidesScreen = (_props: Props) => {
  const guidesQuery = useGetGuides();
  const { t } = useTranslation();
  const { buildCompositeListLabel } = useAccessibility();
  const { colors } = useTheme();
  const styles = useStylesheet(createStyles);

  const { emailGuideRead } = usePreferencesContext<AppPreferences>();

  const isUnread = (guideId: string) => {
    if (guideId !== 'email') return;

    if (emailGuideRead) return false;
    return true;
  };

  useEffect(() => {
    if (!guidesQuery.isLoading && guidesQuery.data) {
      AccessibilityInfo.announceForAccessibility(
        t('guidesScreen.listLoaded', { count: guidesQuery.data.length }),
      );
    }
  }, [guidesQuery.isLoading, guidesQuery.data, t]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={<RefreshControl queries={[guidesQuery]} manual />}
    >
      <SafeAreaView>
        <Section style={styles.list}>
          <View
            accessibilityRole="list"
            accessibilityLabel={t('guidesScreen.guidesList')}
          >
            <OverviewList
              queries={guidesQuery}
              skeleton={{ count: 3, subtitle: false, leading: 'icon' }}
              emptyState={{
                title: t('states.guides.emptyTitle'),
                text: t('states.guides.emptyText'),
              }}
              errorState={{ title: t('states.guides.failedTitle') }}
            >
              {guidesQuery.data?.map((guide, index) => (
                <ListItem
                  key={guide.id}
                  title={guide.listTitle}
                  leadingItem={
                    <OutlineIcon name="guide" color={colors.secondaryText} />
                  }
                  chip={
                    isUnread(guide.id) ? (
                      <StatusChip
                        label={t('serviceInfo.guides.new')}
                        tone="info"
                      />
                    ) : undefined
                  }
                  accessibilityRole="button"
                  accessibilityLabel={buildCompositeListLabel(
                    [
                      guide.listTitle,
                      isUnread(guide.id) ? t('guidesScreen.unreadGuide') : '',
                    ],
                    index,
                    guidesQuery.data.length,
                  )}
                  accessibilityHint={t('guidesScreen.tapToOpenGuide')}
                  linkTo={{
                    screen: 'Guide',
                    params: { id: guide.id },
                  }}
                />
              ))}
            </OverviewList>
          </View>
        </Section>
        <BottomBarSpacer />
      </SafeAreaView>
    </ScrollView>
  );
};

// The card's own 8 px plus these 8: 16 px under the header
const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    list: { paddingTop: spacing[2] },
  });
