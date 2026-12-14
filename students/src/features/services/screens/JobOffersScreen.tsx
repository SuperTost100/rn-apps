import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import {
  BottomBarSpacer,
  OverviewList,
  RefreshControl,
  Section,
  Theme,
  useStylesheet,
} from '@polito/lib/ui';

import { useGetJobOffers } from '../../../core/queries/jobOfferHooks';
import { JobOfferListItem } from '../components/JobOfferListItem';

export const JobOffersScreen = () => {
  const { t } = useTranslation();
  const jobOffersQuery = useGetJobOffers();
  const styles = useStylesheet(createStyles);

  const listLabel = `${t('jobOffersScreen.jobOffersList')} - ${jobOffersQuery.data?.length || 0} ${t('jobOffersScreen.jobOffersAvailable')}`;

  useEffect(() => {
    if (!jobOffersQuery.isLoading && jobOffersQuery.data) {
      AccessibilityInfo.announceForAccessibility(
        t('jobOffersScreen.listLoaded', { count: jobOffersQuery.data.length }),
      );
    }
  }, [jobOffersQuery.isLoading, jobOffersQuery.data, t]);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={<RefreshControl queries={[jobOffersQuery]} manual />}
    >
      <SafeAreaView>
        <Section style={styles.list}>
          <View accessibilityRole="list" accessibilityLabel={listLabel}>
            <OverviewList
              queries={jobOffersQuery}
              skeleton={{ count: 4, titleLines: 2, subtitleLines: 2 }}
              emptyState={{
                title: t('states.jobOffers.emptyTitle'),
                text: t('states.jobOffers.emptyText'),
              }}
              errorState={{ title: t('states.jobOffers.failedTitle') }}
            >
              {jobOffersQuery?.data?.map((jobOffer, index) => (
                <JobOfferListItem
                  jobOffer={jobOffer}
                  key={jobOffer.id}
                  index={index}
                  totalData={jobOffersQuery.data?.length || 0}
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
