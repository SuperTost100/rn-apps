import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { faBell } from '@fortawesome/free-regular-svg-icons';
import { useQuietQueryErrors } from '@polito/lib/core';
import { IconButton, UnreadBadge, useTheme } from '@polito/lib/ui';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useInbox } from '../../../core/hooks/useInbox';
import { TeachingStackParamList } from './TeachingNavigator';

interface Props {
  /** The header's foreground colour */
  color?: string;
}

/**
 * The bell on the Teaching header, with the inbox's unread count: the same
 * number as the Teaching tab's badge. It opens the inbox.
 */
export const InboxBell = ({ color }: Props) => {
  const { t } = useTranslation();
  const { colors, controls } = useTheme();
  const navigation =
    useNavigation<NativeStackNavigationProp<TeachingStackParamList>>();
  const { counts, notificationsQuery, messagesQuery, ticketsQuery } =
    useInbox();
  // A count that fails to load shows no badge, without an alert
  useQuietQueryErrors([notificationsQuery, messagesQuery, ticketsQuery]);
  const unread = counts.all;

  return (
    <View style={styles.container}>
      <IconButton
        icon={faBell}
        color={color}
        size={controls.iconSize}
        accessibilityLabel={
          unread
            ? t('inboxScreen.bellLabelUnread', { count: unread })
            : t('inboxScreen.bellLabel')
        }
        onPress={() => navigation.navigate('Inbox')}
      />
      {unread > 0 && (
        <View
          pointerEvents="none"
          style={[styles.badge, { borderColor: colors.header }]}
        >
          <UnreadBadge text={unread > 99 ? '99+' : unread} isNumeric />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  // Overlapping the upper-right shoulder of the bell inside its 48 px box,
  // with a header-coloured ring separating the red pill from the bell stroke
  badge: {
    position: 'absolute',
    top: 3,
    right: 0,
    borderWidth: 2,
    borderRadius: 999,
  },
});
