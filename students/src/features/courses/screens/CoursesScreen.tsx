import { useTranslation } from 'react-i18next';
import { SafeAreaView, ScrollView, View } from 'react-native';

import { useAccessibility, useQueryStates } from '@polito/lib/core';
import {
  BottomBarSpacer,
  OverviewList,
  QueryStateView,
  RefreshControl,
  Section,
  SectionHeader,
  useTheme,
} from '@polito/lib/ui';

import { useGetCourses } from '../../../core/queries/courseHooks';
import { CourseOverview } from '../../../core/types/api';
import { CourseListItem } from '../components/CourseListItem';

export const CoursesScreen = () => {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const coursesQuery = useGetCourses();
  const states = useQueryStates(coursesQuery);
  const { getListAccessibilityProps } = useAccessibility();

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={{
        paddingVertical: spacing[5],
      }}
      refreshControl={<RefreshControl queries={[coursesQuery]} manual />}
    >
      <SafeAreaView>
        {states.status !== 'ready' && (
          <Section>
            <QueryStateView
              states={states}
              skeleton={{ count: 6, leading: 'tile' }}
              emptyState={{
                title: t('states.courses.emptyTitle'),
                text: t('states.courses.emptyText'),
              }}
              errorState={{ title: t('states.courses.failedTitle') }}
            >
              {null}
            </QueryStateView>
          </Section>
        )}
        {states.status === 'ready' &&
          coursesQuery.data &&
          (coursesQuery.data.length > 0 ? (
            Object.entries(
              coursesQuery.data.reduce(
                (byPeriod, course) => {
                  (byPeriod[course.teachingPeriod] =
                    byPeriod[course.teachingPeriod] ?? []).push(course);
                  return byPeriod;
                },
                {} as Record<string, CourseOverview[]>,
              ) as Record<string, CourseOverview[]>,
            ).map(([period, courses]) => (
              <Section key={period}>
                <SectionHeader
                  title={
                    period !== 'undefined'
                      ? `${t('common.period')} ${period}`
                      : t('coursesScreen.otherCoursesSectionTitle')
                  }
                  accessibilityLabel={`${
                    period !== 'undefined'
                      ? `${t('common.period')} ${period}`
                      : t('coursesScreen.otherCoursesSectionTitle')
                  }. ${t('coursesScreen.total', { total: courses.length })}`}
                />
                <View
                  {...getListAccessibilityProps(
                    period !== 'undefined'
                      ? `${t('common.period')} ${period}`
                      : t('coursesScreen.otherCoursesSectionTitle'),
                    courses.length,
                  )}
                >
                  <OverviewList indented>
                    {courses.map((course, index) => (
                      <CourseListItem
                        key={course.shortcode + '' + course.id}
                        course={course}
                        index={index}
                        total={courses.length}
                        showAllModules={true}
                      />
                    ))}
                  </OverviewList>
                </View>
              </Section>
            ))
          ) : (
            <OverviewList emptyStateText={t('coursesScreen.emptyState')} />
          ))}
        <BottomBarSpacer />
      </SafeAreaView>
    </ScrollView>
  );
};
