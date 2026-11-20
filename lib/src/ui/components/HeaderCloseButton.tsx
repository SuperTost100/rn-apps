import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { faTimes } from '@fortawesome/free-solid-svg-icons';
import { useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { useTheme } from '../hooks/useTheme';
import { popScreen } from '../utils/navigation';
import { Icon } from './Icon';

const HeaderCloseButton = ({
  navigation,
}: {
  navigation: NativeStackNavigationProp<any>;
}) => {
  const { t } = useTranslation();
  const { spacing } = useTheme();
  const route = useRoute();

  return (
    <Pressable
      onPress={() => popScreen(navigation, route.key)}
      accessibilityLabel={t('common.close')}
      accessibilityRole="button"
      style={{ padding: spacing['2'] }}
    >
      <Icon icon={faTimes} size={24} />
    </Pressable>
  );
};

export const createHeaderCloseButton =
  (navigation: NativeStackNavigationProp<any>) => () => (
    <HeaderCloseButton navigation={navigation} />
  );
