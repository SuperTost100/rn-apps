import { useContext, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { faChevronDown, faSchool } from '@fortawesome/free-solid-svg-icons';
import { MenuComponentRef } from '@react-native-menu/menu';

import { hideFromScreenReader } from '../../../core/accessibility/hideFromScreenReader';
import { usePreferencesContext } from '../../../core/contexts/PreferencesContext';
import { Icon, Row, StatefulMenuView, Text } from '../../../ui/components';
import { HeaderForegroundContext } from '../../../ui/components/AppHeader';
import { useTextScale } from '../../../ui/hooks/useTextScale';
import { useTheme } from '../../../ui/hooks/useTheme';
import { useGetSite, useGetSites } from '../queries/placesHooks';

export const CampusSelector = () => {
  const { t } = useTranslation();
  const { spacing, colors, fontSizes } = useTheme();
  const { isLarge } = useTextScale();
  const { data: sites } = useGetSites();
  const { campusId, updatePreference } = usePreferencesContext();
  const campus = useGetSite(campusId);
  const menuRef = useRef<MenuComponentRef>(null);
  // On the navy header the link colour would not be readable
  const headerForeground = useContext(HeaderForegroundContext);
  const color = headerForeground ?? colors.link;
  // At large text Places puts the campus on its own line under the title,
  // where its name shows in full instead of "Se..."
  const ownLine = isLarge && !!headerForeground;

  return (
    <StatefulMenuView
      ref={menuRef}
      accessible
      accessibilityRole="button"
      accessibilityLabel={[t('common.campus'), campus?.name]
        .filter(Boolean)
        .join(', ')}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => menuRef.current?.show()}
      style={{ maxWidth: '100%', flexShrink: 1 }}
      title={t('common.campus')}
      onPressAction={({ nativeEvent: { event: newCampusId } }) => {
        updatePreference(
          'campusId',
          sites?.data?.find(s => s.id === newCampusId)?.id,
        );
      }}
      actions={
        sites?.data?.map(site => ({
          id: site.id,
          title: site.name,
          state: campusId === site.id ? 'on' : undefined,
        })) ?? []
      }
    >
      <Row
        align="center"
        mr={2}
        gap={0.5}
        style={{ maxWidth: '100%' }}
        {...hideFromScreenReader}
      >
        <Icon icon={faSchool} color={color} />
        <Text
          variant="link"
          numberOfLines={ownLine ? 2 : 1}
          ellipsizeMode="tail"
          style={{
            flexShrink: 1,
            marginLeft: spacing[1],
            color,
          }}
        >
          {campus?.name ?? t('common.campus')}
        </Text>
        <Icon icon={faChevronDown} color={color} size={fontSizes.xs} />
      </Row>
    </StatefulMenuView>
  );
};
