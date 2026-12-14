import { View } from 'react-native';

import { getHtmlTextContent } from '@polito/lib/core';
import { Card, HtmlView, Section, SectionHeader } from '@polito/lib/ui';
import { GuideSection } from '@polito/student-api-client';

type Props = {
  section: GuideSection;
};

/** One part of a guide: its title as a section header, the text in a card */
export const GuideSectionListItem = ({ section }: Props) => {
  return (
    <Section>
      <SectionHeader title={section.title} ellipsizeTitle={false} />
      <Card padded>
        {/* a11y: manual test required — alt text not forwarded to FastImage */}
        <View
          accessible={true}
          accessibilityLabel={getHtmlTextContent(section.content)}
          importantForAccessibility="no-hide-descendants"
        >
          <HtmlView
            props={{
              source: { html: section.content },
              baseStyle: { padding: 0 },
            }}
            variant="longProse"
          />
        </View>
      </Card>
    </Section>
  );
};
