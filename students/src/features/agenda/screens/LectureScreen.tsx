import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  ListRenderItemInfo,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';

import { usePreferencesContext } from '@polito/lib/core';
import { courseColors } from '@polito/lib/features/courses';
import { useGetPerson } from '@polito/lib/features/people';
import { resolvePlaceId } from '@polito/lib/features/places';
import {
  BottomActionBar,
  CourseTile,
  CtaButton,
  ListItem,
  OutlineIcon,
  OverviewList,
  PersonListItem,
  Swiper,
  Theme,
  useStylesheet,
  useTheme,
} from '@polito/lib/ui';
import { VirtualClassroomRecording } from '@polito/student-api-client';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { AppPreferences } from '~/core/types/preferences.ts';

import { VideoPlayer } from '../../../core/components/VideoPlayer';
import { useGetCourseVirtualClassrooms } from '../../../core/queries/courseHooks';
import { isRecordedVC } from '../../courses/utils/lectures';
import { AgendaStackParamList } from '../components/AgendaNavigator';
import { EventHead } from '../components/EventHead';
import { useAgendaDialog } from '../hooks/useAgendaDialog';
import { cleanupPastSingleEvents } from '../utils/hiddenEvents';
import { placesStack } from '../utils/placesStack';

type Props = NativeStackScreenProps<AgendaStackParamList, 'Lecture'>;

export const LectureScreen = ({ route, navigation }: Props) => {
  const { item: lecture } = route.params;
  const associatedVirtualClassrooms = lecture.virtualClassrooms;
  const { t } = useTranslation();
  const { colors } = useTheme();
  const styles = useStylesheet(createStyles);
  const teacherQuery = useGetPerson(lecture.teacherId);
  const { data: virtualClassrooms } = useGetCourseVirtualClassrooms(
    lecture.courseId,
  );
  const {
    courses: coursesPrefs,
    updatePreference,
    language,
  } = usePreferencesContext<AppPreferences>();
  const agendaDialog = useAgendaDialog();

  const coursePrefs = useMemo(() => {
    if (!lecture?.uniqueShortcode) {
      return null;
    }
    return coursesPrefs[lecture?.uniqueShortcode];
  }, [lecture?.uniqueShortcode, coursesPrefs]);
  const [currentIndex, setCurrentVideoIndex] = useState<number>(0);
  const [isFullScreen, setIsFullScreen] = useState<boolean>(false);
  const [currentVideoTitle, setCurrentVideoTitle] = useState<string>();

  const handleSetCurrentPageIndex = (newIndex: number) => {
    setCurrentVideoIndex(newIndex);
    const title = associatedVirtualClassrooms?.[newIndex]?.title;
    if (title) {
      AccessibilityInfo.announceForAccessibility(title);
    }
  };

  const toggleFullScreen = (value: boolean) => {
    setIsFullScreen(value);
  };

  const { width, height } = useWindowDimensions();
  const inlineVideoMaxHeight = Math.min((width / 16) * 9, height * 0.55);

  const renderItem = ({
    item,
    index,
  }: ListRenderItemInfo<VirtualClassroomRecording>) => {
    return (
      <View
        style={{
          width,
          height: isFullScreen ? height : undefined,
          maxHeight: isFullScreen ? undefined : inlineVideoMaxHeight,
          display: isFullScreen && index !== currentIndex ? 'none' : 'flex',
        }}
      >
        <VideoPlayer
          source={{ uri: item.videoUrl }}
          poster={item.coverUrl ?? undefined}
          toggleFullScreen={toggleFullScreen}
          currentIndex={currentIndex}
          index={index}
        />
      </View>
    );
  };

  const [playingVC, setPlayingVC] = useState<VirtualClassroomRecording[]>([]);

  useEffect(() => {
    if (!associatedVirtualClassrooms || !virtualClassrooms) return;

    setCurrentVideoTitle(associatedVirtualClassrooms[currentIndex]?.title);
    setPlayingVC(
      associatedVirtualClassrooms
        .map(vc => {
          const apiVC = virtualClassrooms.find(vcs => vcs.id === vc.id);

          return apiVC as VirtualClassroomRecording;
        })
        .filter(vc => vc && vc?.videoUrl),
    );
  }, [associatedVirtualClassrooms, currentIndex, virtualClassrooms]);

  const getOrCreateCoursePrefs = () =>
    coursePrefs ?? {
      color: lecture.color ?? courseColors[0].color,
      icon: lecture.icon,
      isHidden: false,
      isHiddenInAgenda: false,
    };

  const changeEventVisibility = () => {
    if (!lecture.uniqueShortcode) {
      return;
    }
    const basePrefs = getOrCreateCoursePrefs();
    const cleanedSingleEvents = cleanupPastSingleEvents(
      basePrefs.singleItemsToHideInAgenda,
    );

    updatePreference('courses', {
      ...coursesPrefs,
      [lecture.uniqueShortcode]: {
        ...basePrefs,
        itemsToHideInAgenda: [
          ...(basePrefs.itemsToHideInAgenda || []),
          {
            start: lecture.fromTime,
            end: lecture.toTime,
            day: lecture.start.weekday,
            room: lecture.place ? resolvePlaceId(lecture.place) : '',
          },
        ],
        singleItemsToHideInAgenda: cleanedSingleEvents,
      },
    });
    navigation.pop();
  };

  const changeSingleEventVisibility = () => {
    if (!lecture.uniqueShortcode) {
      return;
    }
    const basePrefs = getOrCreateCoursePrefs();
    const cleanedSingleEvents = cleanupPastSingleEvents(
      basePrefs.singleItemsToHideInAgenda,
    );

    updatePreference('courses', {
      ...coursesPrefs,
      [lecture.uniqueShortcode]: {
        ...basePrefs,
        singleItemsToHideInAgenda: [
          ...cleanedSingleEvents,
          {
            start: lecture.fromTime,
            end: lecture.toTime,
            day: lecture.start.toString(),
            room: lecture.place ? resolvePlaceId(lecture.place) : '',
          },
        ],
      },
    });
    navigation.pop();
  };

  const hideEvent = () => {
    agendaDialog.hideEvent(
      () => changeSingleEventVisibility(),
      () => changeEventVisibility(),
    );
  };

  const liveColor = coursePrefs?.color ?? lecture.color;
  const liveIcon = coursePrefs?.icon ?? lecture.icon;

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.screen}
        contentInsetAdjustmentBehavior="automatic"
        scrollEnabled={!isFullScreen}
      >
        {playingVC &&
          playingVC.length === 1 &&
          playingVC[0] &&
          isRecordedVC(playingVC[0]) && (
            <View
              style={
                isFullScreen ? undefined : { maxHeight: inlineVideoMaxHeight }
              }
            >
              <VideoPlayer
                source={{ uri: playingVC[0].videoUrl }}
                toggleFullScreen={toggleFullScreen}
                poster={playingVC[0].coverUrl ?? undefined}
              />
            </View>
          )}
        {playingVC && playingVC.length > 1 && (
          <View
            style={{
              height: isFullScreen ? '100%' : 'auto',
              width: isFullScreen ? '100%' : 'auto',
            }}
          >
            <Swiper
              isFullScreen={isFullScreen}
              items={playingVC}
              renderItem={renderItem}
              keyExtractor={item => item.id.toString()}
              onIndexChanged={handleSetCurrentPageIndex}
            />
          </View>
        )}

        {/* playingVC && isLiveVC(playingVC[0]) && (
        // TODO: handle live VC
          <View />
          <CtaButton title={t('courseVirtualClassroomScreen.liveCta')} action={Linking.openURL(lecture.)}/>
        ) */}
        <EventHead
          caption={t('common.lecture')}
          subtitle={currentVideoTitle || lecture.description || undefined}
          date={lecture.start.setLocale(language).toFormat('ccc, d LLL yyyy')}
          time={`${lecture.fromTime} - ${lecture.toTime}`}
        />
        <OverviewList indented style={styles.list}>
          {lecture?.place && (
            <ListItem
              leadingItem={
                <OutlineIcon name="pin" color={colors.secondaryText} />
              }
              title={lecture.place.name || '-'}
              subtitle={t('lectureScreen.roomSubtitle')}
              accessibilityLabel={t('lectureScreen.roomLabel', {
                room: lecture.place.name,
              })}
              isAction
              onPress={() => {
                navigation.navigate(placesStack(navigation), {
                  screen: 'Place',
                  params: {
                    placeId: resolvePlaceId(lecture.place!),
                    isCrossNavigation: true,
                  },
                });
              }}
            />
          )}
          {teacherQuery.data && (
            <PersonListItem
              person={teacherQuery.data}
              subtitle={t('common.teacher')}
            />
          )}
          <ListItem
            title={t('lectureScreen.openCourse')}
            subtitle={t('lectureScreen.openCourseSubtitle')}
            accessibilityLabel={t('lectureScreen.openCourseLabel', {
              course: lecture.title,
            })}
            leadingItem={<CourseTile color={liveColor} icon={liveIcon} />}
            linkTo={{
              screen: 'Course',
              params: { id: lecture.courseId },
            }}
          />
        </OverviewList>
      </ScrollView>
      {!isFullScreen && (
        <BottomActionBar>
          <CtaButton
            title={t('lectureScreen.hideEventButtonTitle')}
            action={hideEvent}
            variant="outlined"
            destructive
            absolute={false}
            accessibilityHint={t('lectureScreen.hideEventHint')}
            containerStyle={styles.actionButton}
          />
        </BottomActionBar>
      )}
    </View>
  );
};

const createStyles = ({ spacing }: Theme) =>
  StyleSheet.create({
    screen: {
      flex: 1,
    },
    list: {
      marginTop: spacing[4],
      marginBottom: spacing[4],
    },
    actionButton: {
      padding: 0,
    },
  });
