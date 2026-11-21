import { useCallback } from 'react';

import { useQuietQueryErrors } from '@polito/lib/core';
import {
  CourseModuleEdition,
  MessageType,
  Notification,
} from '@polito/student-api-client';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { CourseTabsParamList } from '../../features/courses/navigation/CourseNavigator';
import { notificationCourseId } from '../../features/inbox/inboxItems';
import { useGetNotifications } from '../queries/studentHooks';
import { RootParamList } from '../types/navigation';
import {
  PushNotificationPayload,
  RemoteMessage,
  UnreadNotificationsByScope,
} from '../types/notifications';
import { useMarkAsRead } from './useMarkAsRead';
import { useMfaChallengeHandler } from './useMfaChallengeHandler';

const getPath = (root: any, path: readonly (string | number)[]): any => {
  let cur = root;
  for (let i = 0; i < path.length; i++) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[path[i]];
  }
  return cur;
};

const pushAtPath = (
  root: Record<string, any>,
  path: readonly (string | number)[],
  item: Notification,
) => {
  if (path.length === 0) return;
  let cur = root;
  for (let i = 0; i < path.length - 1; i++) {
    const key = String(path[i]);
    const next = cur[key];
    if (next == null || typeof next !== 'object' || Array.isArray(next)) {
      cur[key] = {};
    }
    cur = cur[key];
  }
  const leaf = String(path[path.length - 1]);
  const existing = cur[leaf];
  if (Array.isArray(existing)) {
    existing.push(item);
  } else {
    cur[leaf] = [item];
  }
};

type NotificationIndex = {
  byScope: UnreadNotificationsByScope;
  countByCourse: Map<number, number>;
};

const EMPTY_INDEX: NotificationIndex = {
  byScope: {} as UnreadNotificationsByScope,
  countByCourse: new Map(),
};

// Build the scope tree and per-course unread counts once per notifications array
// instead of recomputing them in every CourseFileRow / CourseListItem / TicketRow
const indexCache = new WeakMap<Notification[], NotificationIndex>();

const getNotificationIndex = (
  list: Notification[] | undefined,
): NotificationIndex => {
  if (!list || list.length === 0) return EMPTY_INDEX;
  const cached = indexCache.get(list);
  if (cached) return cached;

  const byScope: Record<string, any> = {};
  const countByCourse = new Map<number, number>();
  for (const notif of list) {
    if (notif.isRead) continue;
    if (notif.scope && notif.scope.length > 0) {
      pushAtPath(byScope, notif.scope, notif);
    }
    const courseId = notificationCourseId(notif);
    if (courseId !== undefined) {
      countByCourse.set(courseId, (countByCourse.get(courseId) ?? 0) + 1);
    }
  }
  const built: NotificationIndex = {
    byScope: byScope as UnreadNotificationsByScope,
    countByCourse,
  };
  indexCache.set(list, built);
  return built;
};

const CourseTransactionId = {
  avvisidoc: 'avvisidoc',
  videolezioni: 'videolezioni',
  virtualclassroom: 'virtualclassroom',
  matdid: 'matdid',
} as const;

type CourseTransactionId =
  (typeof CourseTransactionId)[keyof typeof CourseTransactionId];

const TransactionId = {
  ...MessageType,
  ...CourseTransactionId,
  ticket: 'ticket',
  booking: 'booking',
  avvisi: 'avvisi',
} as const;

type TransactionId = (typeof TransactionId)[keyof typeof TransactionId];

const courseTransactionsMapping: Record<
  CourseTransactionId,
  {
    section: 'notices' | 'lectures' | 'files';
    screen: keyof CourseTabsParamList;
  }
> = {
  avvisidoc: { section: 'notices', screen: 'CourseNoticesScreen' },
  videolezioni: { section: 'lectures', screen: 'CourseLecturesScreen' },
  virtualclassroom: { section: 'lectures', screen: 'CourseLecturesScreen' },
  matdid: { section: 'files', screen: 'CourseFilesScreen' },
};

const useUnreadNotificationsByScope = () => {
  const notificationsQuery = useGetNotifications();
  // Badges: a failed load leaves them as they were, with nothing to say
  useQuietQueryErrors(notificationsQuery);
  return getNotificationIndex(notificationsQuery.data?.data);
};

const extractSubtreeNotifications = (root: any) => {
  const notifications: Notification[] = [];
  const exploreNode = (node: any) => {
    if (Array.isArray(node)) {
      notifications.push(...(node as any[]));
    } else if (typeof node === 'object') {
      Object.values(node).forEach(exploreNode);
    }
  };
  exploreNode(root);
  return notifications;
};

type PathExtractor<T, Paths extends readonly unknown[] = readonly []> =
  T extends Array<Notification>
    ? Paths
    : T extends object
      ?
          | Paths
          | {
              [K in keyof T]: PathExtractor<T[K], readonly [...Paths, K]>;
            }[keyof T]
      : Paths;

export const useNotifications = () => {
  const { byScope: unreadNotifications, countByCourse } =
    useUnreadNotificationsByScope();
  const markAsRead = useMarkAsRead();

  const clearNotificationScope = useCallback(
    (notificationScope: PathExtractor<UnreadNotificationsByScope>) => {
      const target = getPath(
        unreadNotifications,
        notificationScope as readonly (string | number)[],
      );
      if (target === undefined) {
        return;
      }
      const notificationsToClear = extractSubtreeNotifications(target);

      if (
        !Array.isArray(notificationsToClear) ||
        !notificationsToClear.length
        // BEWARE! Promise.all([]) is like Promise.resolve()!
      ) {
        return;
      }

      // Sent once per notification in a session, so a screen whose effect
      // runs again when the list refreshes does not send it again
      return markAsRead.notifications(notificationsToClear.map(n => n.id));
    },
    [markAsRead, unreadNotifications],
  );

  const getUnreadsCount = useCallback(
    (
      path: PathExtractor<UnreadNotificationsByScope>,
      /**
       * Only count direct children
       */
      summarize = false,
    ) => {
      const root = getPath(
        unreadNotifications,
        path as readonly (string | number)[],
      );
      if (root === undefined) return undefined;
      const visitNode = (node: object | Notification[]): number => {
        if (Array.isArray(node)) {
          return node.length ?? 0;
        }
        if (summarize) {
          return Object.keys(node ?? {}).length ?? 0;
        }
        return Object.values(node ?? {}).reduce(
          (acc, val) => acc + visitNode(val),
          0,
        );
      };
      return visitNode(root) || undefined;
    },
    [unreadNotifications],
  );

  // Read from each scope the way the inbox reads it, whatever the scope's
  // depth, so a course's badge and its rows in the inbox agree
  const getUnreadsCountPerCourse = useCallback(
    (courseId?: number | null, prevEditions?: CourseModuleEdition[]) => {
      if (courseId === undefined || !prevEditions) return 0;
      let total = courseId ? (countByCourse.get(courseId) ?? 0) : 0;
      for (const edition of prevEditions) {
        const id = Number(edition.id);
        if (id !== courseId) {
          total += countByCourse.get(id) ?? 0;
        }
      }
      return total || undefined;
    },
    [countByCourse],
  );

  return {
    clearNotificationScope,
    getUnreadsCount,
    getUnreadsCountPerCourse,
  };
};

/**
 * Push notification tap routing, kept separate from useNotifications so list
 * rows checking unread counts do not mount useNavigation or useMfaChallengeHandler.
 */
export const useNotificationNavigation = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const { refetch: refetchMfaChallenge } = useMfaChallengeHandler();

  const navigateToUpdate = useCallback(
    (notification?: RemoteMessage) => {
      if (!notification || !notification.data?.polito_transaction) {
        return;
      }
      let payload: PushNotificationPayload | null = null;
      try {
        payload = JSON.parse(
          notification.data?.payload ?? 'null',
        ) as PushNotificationPayload | null;
      } catch {
        // A malformed payload only means there is no detail screen to open.
      }
      const transaction = notification.data.polito_transaction as TransactionId;
      // Course
      const mapping =
        courseTransactionsMapping[transaction as CourseTransactionId];
      if (mapping) {
        if (payload?.inc) {
          navigation.navigate('TeachingTab', {
            screen: 'Course',
            params: {
              id: payload.inc,
              screen: mapping.screen,
            },
            initial: false,
          });
        }
      }
      // Tickets
      if (transaction === TransactionId.ticket && payload?.idTicket) {
        navigation.navigate('ServicesTab', {
          screen: 'Ticket',
          params: {
            id: payload.idTicket,
          },
          initial: false,
        });
      }
      // News
      if (
        transaction === TransactionId.avvisi &&
        payload?.origine !== 'personali' &&
        payload?.idAvviso
      ) {
        navigation.navigate('ServicesTab', {
          screen: 'NewsItem',
          params: {
            id: payload.idAvviso,
          },
          initial: false,
        });
      }

      // Messages: the inbox, where they are listed with the rest. The
      // payload as typed has no message id to open the message itself
      if (
        transaction !== TransactionId.Mfa &&
        (Object.values(MessageType) as string[]).includes(transaction)
      ) {
        navigation.navigate('TeachingTab', {
          screen: 'Inbox',
          initial: false,
        });
      }

      if (transaction === TransactionId.Mfa) {
        refetchMfaChallenge().catch(console.error);
      }
    },
    [navigation, refetchMfaChallenge],
  );

  return { navigateToUpdate };
};
