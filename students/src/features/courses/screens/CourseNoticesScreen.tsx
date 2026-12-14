import { useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, View } from 'react-native';

import {
  getHtmlTextContent,
  useAccessibility,
  useAccessibilityFocusOnScreenFocus,
  useAnnounceLoading,
  usePreferencesContext,
  useQueryStates,
} from '@polito/lib/core';
import {
  BottomBarSpacer,
  CardRow,
  ListItem,
  OutlineIcon,
  QueryStateView,
  RefreshControl,
  Theme,
  useStylesheet,
  useTheme,
} from '@polito/lib/ui';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useNotifications } from '../../../core/hooks/useNotifications';
import { useOnLeaveScreen } from '../../../core/hooks/useOnLeaveScreen';
import {
  useGetCourseNotices,
  useGetCourses,
} from '../../../core/queries/courseHooks';
import { AppPreferences } from '../../../core/types/preferences';
import { TeachingStackParamList } from '../../teaching/components/TeachingNavigator';
import { useCourseContext } from '../contexts/CourseContext';
import { uniqueShortcodeOf } from '../utils/courses';
import { useNoticeWhen } from '../utils/noticeWhen';

/**
 * The course's announcements in one card, newest first: the megaphone, the
 * text's start as the title on up to two lines, and when it was posted.
 * Unread ones have a bold title and the unread dot.
 */
export const CourseNoticesScreen = () => {
  const screenRef = useAccessibilityFocusOnScreenFocus<FlatList>(1400);
  const { t } = useTranslation();
  const styles = useStylesheet(createStyles);
  const { colors } = useTheme();
  const courseId = useCourseContext();
  const navigation =
    useNavigation<NativeStackNavigationProp<TeachingStackParamList>>();
  const noticesQuery = useGetCourseNotices(courseId);
  const { data: courses } = useGetCourses();
  const states = useQueryStates(noticesQuery);
  useAnnounceLoading(noticesQuery.isLoading);
  const {
    accessibilityListLabel,
    getListAccessibilityProps,
    getListItemAccessibilityProps,
    announceIfEnabled,
  } = useAccessibility();
  const { getUnreadsCount, clearNotificationScope } = useNotifications();
  const { language } = usePreferencesContext<AppPreferences>();
  const when = useNoticeWhen(language);

  const notices = useMemo(
    () =>
      [...(noticesQuery.data ?? [])]
        .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime())
        .map(notice => ({
          ...notice,
          // Paragraphs and list items end with a space, so words of two
          // blocks do not run together
          text: getHtmlTextContent(
            notice.content.replace(/<\/(p|li|div|h\d)>|<br\s*\/?>/gi, ' $&'),
          )
            .replace(/\s+/g, ' ')
            .trim(),
        })),
    [noticesQuery.data],
  );
  const scope = useMemo(
    () => ['teaching', 'courses', `${courseId}`, 'notices'] as const,
    [courseId],
  );

  useOnLeaveScreen(() => {
    clearNotificationScope(scope);
  });

  // Screen readers hear how many announcements there are, or none
  const isEmpty = states.status === 'empty';
  const count = states.status === 'ready' ? notices.length : undefined;
  useFocusEffect(
    useCallback(() => {
      if (!isEmpty && count === undefined) return;
      const timeout = setTimeout(() => {
        announceIfEnabled(
          isEmpty
            ? t('states.notices.emptyTitle')
            : t('common.listWithCount', {
                name: t('courseNoticesTab.title'),
                count,
              }),
        );
      }, 300);
      return () => clearTimeout(timeout);
    }, [isEmpty, count, t, announceIfEnabled]),
  );

  type Notice = (typeof notices)[number];
  const renderNotice = ({
    item: notice,
    index,
  }: {
    item: Notice;
    index: number;
  }) => {
    const unread = !!getUnreadsCount([...scope, `${notice.id}`]);
    const posted = when(notice.publishedAt);
    return (
      <CardRow index={index} count={notices.length}>
        <ListItem
          title={notice.text}
          subtitle={posted}
          unread={unread}
          leadingItem={
            <OutlineIcon
              name="megaphone"
              color={unread ? colors.title : colors.secondaryText}
            />
          }
          {...getListItemAccessibilityProps(index)}
          accessibilityLabel={[
            unread ? t('primitives.unread') : undefined,
            notice.text.slice(0, 160),
            posted,
            accessibilityListLabel(index, notices.length),
            unread ? t('courseNoticesTab.messageReadAfterGoBack') : undefined,
          ]
            .filter(Boolean)
            .join(', ')}
          accessibilityHint={t('common.tapToNavigate')}
          linkTo={{
            screen: 'Notice',
            params: { noticeId: notice.id, courseId },
          }}
        />
      </CardRow>
    );
  };

  // A course can have many announcements: the rows are a FlatList, and the
  // loading, empty and failed states sit in its header
  return (
    <FlatList
      ref={screenRef}
      {...getListAccessibilityProps(
        t('courseNoticesTab.title'),
        states.status === 'ready' ? notices.length : 0,
      )}
      data={states.status === 'ready' ? notices : []}
      keyExtractor={notice => String(notice.id)}
      renderItem={renderNotice}
      ListHeaderComponent={
        states.status === 'ready' ? (
          <View style={styles.first} />
        ) : (
          <View style={styles.first}>
            <QueryStateView
              states={states}
              skeleton={{
                count: 5,
                leading: 'icon',
                trailing: 'none',
                titleLines: 2,
                label: t('states.notices.loading'),
              }}
              emptyState={{
                title: t('states.notices.emptyTitle'),
                text: t('course.announcements.emptyText'),
                action: {
                  label: t('navigation.courseSettings'),
                  onPress: () =>
                    navigation.navigate('CoursePreferences', {
                      courseId,
                      uniqueShortcode: uniqueShortcodeOf(courseId, courses),
                    }),
                },
              }}
              errorState={{
                title: t('states.notices.failedTitle'),
                text: t('states.notices.failedText'),
              }}
            >
              {null}
            </QueryStateView>
          </View>
        )
      }
      ListFooterComponent={<BottomBarSpacer />}
      initialNumToRender={12}
      contentInsetAdjustmentBehavior="automatic"
      refreshControl={<RefreshControl manual queries={[noticesQuery]} />}
    />
  );
};

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    // The first card sits 16 px under the tab row (8 here, 8 its own)
    first: {
      marginTop: spacing[2],
    },
  });
