import { ReactElement, memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, TouchableHighlightProps, View } from 'react-native';

import { PersonOverview } from '@polito/student-api-client';

import { Image } from 'expo-image';

import { useGetPersonPicture } from '../../features/people/queries/peopleHooks';
import { useStylesheet } from '../hooks/useStylesheet';
import { Theme } from '../types/Theme';
import { ListItem } from './ListItem';
import { Text } from './Text';

interface Props {
  person: Pick<PersonOverview, 'id' | 'firstName' | 'lastName'> | undefined;
  subtitle?: string | ReactElement;
  navigateEnabled?: boolean;
}

type AvatarPerson = Pick<PersonOverview, 'firstName' | 'lastName'> & {
  id?: PersonOverview['id'];
};

const initialsOf = (person: AvatarPerson) =>
  [person.firstName, person.lastName]
    .map(name => name?.trim().charAt(0) ?? '')
    .join('')
    .toUpperCase();

/**
 * A person's picture, fetched by their id, or their initials on a round
 * tile when they have none or it fails to load. Decorative: the row or card
 * around it names the person.
 */
export const PersonAvatar = memo(
  ({
    person,
    size,
  }: {
    person: AvatarPerson | undefined;
    /** Default: the 40 px leading column */
    size?: number;
  }) => {
    const styles = useStylesheet(createStyles);
    const { data: picture } = useGetPersonPicture(person?.id);
    // The picture that failed, not a flag: a recycled row shows the next
    // person's picture
    const [failedPicture, setFailedPicture] = useState<string>();
    const sized = size ? { width: size, height: size } : undefined;
    return picture && picture !== failedPicture ? (
      <Image
        source={{ uri: picture }}
        style={[styles.avatar, sized]}
        onError={() => setFailedPicture(picture)}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    ) : (
      <View
        style={[styles.avatar, styles.initials, sized]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Text
          variant={size && size > 48 ? 'cardTitle' : 'label'}
          style={styles.initialsText}
          maxFontSize={size && size > 48 ? 32 : 20}
        >
          {person ? initialsOf(person) : ''}
        </Text>
      </View>
    );
  },
);

/**
 * A person: their picture, or their initials on a round avatar, in the
 * leading column
 */
export const PersonListItem = ({
  person,
  subtitle,
  navigateEnabled = true,
  ...rest
}: TouchableHighlightProps & Props) => {
  const { t } = useTranslation();

  const personName = person
    ? `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim()
    : '';

  const accessibilityLabel = [
    typeof subtitle === 'string' && personName ? `${subtitle}: ` : '',
    personName || t('common.staffMemberUnavailable'),
    navigateEnabled && personName ? `. ${t('common.tapToViewContact')}` : '',
  ].join('');

  return (
    <ListItem
      accessibilityRole="button"
      accessible
      leadingItem={<PersonAvatar person={person} />}
      title={person ? `${person.firstName} ${person.lastName}` : ''}
      accessibilityLabel={accessibilityLabel}
      linkTo={
        person?.id && navigateEnabled
          ? {
              screen: 'Person',
              params: { id: person.id },
            }
          : undefined
      }
      subtitle={subtitle}
      {...rest}
    />
  );
};

// The avatar fills the 40 px leading column
const createStyles = ({ colors, controls, shapes }: Theme) =>
  StyleSheet.create({
    avatar: {
      width: controls.leadingSize,
      height: controls.leadingSize,
      borderRadius: shapes.pill,
    },
    initials: {
      backgroundColor: colors.surfaceSunken,
      alignItems: 'center',
      justifyContent: 'center',
    },
    initialsText: {
      color: colors.secondaryText,
    },
  });
