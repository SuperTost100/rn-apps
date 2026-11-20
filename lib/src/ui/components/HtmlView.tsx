import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, TextStyle, View, useWindowDimensions } from 'react-native';
import RenderHTML, {
  HTMLContentModel,
  HTMLElementModel,
  InternalRendererProps,
  RenderHTMLProps,
  TNodeChildrenRenderer,
  useInternalRenderer,
} from 'react-native-render-html';
import Video from 'react-native-video';

import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { render as domToHtml } from 'dom-serializer';
import { ChildNode, Document, Element, hasChildren } from 'domhandler';
import { Text as domText } from 'domhandler';
import { replaceElement } from 'domutils';
import type { ImageLoadEventData } from 'expo-image';
import { parseDocument } from 'htmlparser2';

import { usePreferencesContext } from '../../core/contexts/PreferencesContext';
import { useStylesheet } from '../hooks/useStylesheet';
import { useTextScale } from '../hooks/useTextScale';
import { useTheme } from '../hooks/useTheme';
import { Theme } from '../types/Theme';
import { resolveFontFace } from '../utils/font-face';
import { ActivityIndicator } from './ActivityIndicator';
import { ImageLoader } from './ImageLoader';
import { Text, calculateValueOfPercentage } from './Text';

const createCustomImageRenderer = (variant: string) => {
  return (props: InternalRendererProps<any>) => {
    const navigation = useNavigation<NativeStackNavigationProp<any>>();
    const { rendererProps } = useInternalRenderer('img', props);
    const uri = rendererProps.source.uri ?? '';
    const [naturalSize, setNaturalSize] = useState<{
      width: number;
      height: number;
    }>();
    const { spacing } = useTheme();
    const { width: screenWidth } = useWindowDimensions();
    const onImageLoad = useCallback((e: ImageLoadEventData) => {
      const { width: w, height: h } = e.source;
      if (w > 0 && h > 0) {
        setNaturalSize({ width: w, height: h });
      }
    }, []);

    const onPress = () => {
      if (naturalSize) {
        navigation.navigate('ImageScreen', { ...naturalSize, uri });
      }
    };

    if (variant === 'onboarding') {
      const tnodeStyle = props.tnode.styles?.nativeBlockRet ?? {};
      const contentWidth = screenWidth - spacing[5] * 2;
      const rawWidth = tnodeStyle.width;
      const resolvedWidth =
        typeof rawWidth === 'string' && rawWidth.endsWith('%')
          ? (parseFloat(rawWidth) / 100) * contentWidth
          : typeof rawWidth === 'number'
            ? rawWidth
            : contentWidth;
      const naturalAspectRatio =
        naturalSize && naturalSize.height > 0
          ? naturalSize.width / naturalSize.height
          : undefined;
      const resolvedHeight =
        typeof tnodeStyle.height === 'number'
          ? tnodeStyle.height
          : naturalAspectRatio
            ? resolvedWidth / naturalAspectRatio
            : undefined;
      const imgStyle = {
        ...tnodeStyle,
        width: resolvedWidth,
        ...(resolvedHeight != null
          ? { height: resolvedHeight }
          : { aspectRatio: 16 / 9 }),
      };

      return (
        <ImageLoader
          source={{ uri }}
          onLoad={onImageLoad}
          imageStyle={imgStyle}
          containerStyle={{
            ...imgStyle,
            alignSelf: 'center',
            marginVertical: spacing[3],
          }}
          resizeMode="contain"
        />
      );
    }

    return (
      <ImageLoader
        source={{ uri }}
        onLoad={onImageLoad}
        imageStyle={{ height: 200 }}
        containerStyle={{ height: 200 }}
        resizeMode="cover"
        onTouchStart={onPress}
      />
    );
  };
};

const customHTMLElementModels = {
  video: HTMLElementModel.fromCustomModel({
    tagName: 'video',
    contentModel: HTMLContentModel.block,
    isVoid: true,
  }),
};

const createCustomVideoRenderer = (variant: string) => {
  return (props: InternalRendererProps<any>) => {
    const { width: screenWidth } = useWindowDimensions();
    const uri = props.tnode.attributes.src ?? '';
    const [isLoading, setIsLoading] = useState(true);
    const [aspectRatio, setAspectRatio] = useState<number>();
    const { spacing } = useTheme();
    const onBuffer = useCallback(
      ({ isBuffering }: { isBuffering: boolean }) => {
        setIsLoading(isBuffering);
      },
      [],
    );

    const onLoad = useCallback((data: any) => {
      setIsLoading(false);
      const { width: w, height: h } = data.naturalSize ?? {};
      if (w && h) {
        setAspectRatio(w / h);
      }
    }, []);

    if (variant === 'onboarding') {
      const tnodeStyle = props.tnode.styles?.nativeBlockRet ?? {};
      const contentWidth = screenWidth - spacing[5] * 2;
      const rawWidth = tnodeStyle.width;
      const resolvedWidth =
        typeof rawWidth === 'string' && rawWidth.endsWith('%')
          ? (parseFloat(rawWidth) / 100) * contentWidth
          : typeof rawWidth === 'number'
            ? rawWidth
            : contentWidth;
      const resolvedHeight =
        typeof tnodeStyle.height === 'number'
          ? tnodeStyle.height
          : resolvedWidth / (aspectRatio ?? 16 / 9);
      const videoStyle = {
        ...tnodeStyle,
        width: resolvedWidth,
        height: resolvedHeight,
      };

      return (
        <View style={{ alignSelf: 'center', padding: spacing[3] }}>
          <Video
            source={{ uri }}
            controls={false}
            muted={true}
            resizeMode="contain"
            paused={false}
            repeat={true}
            onBuffer={onBuffer}
            onLoad={onLoad}
            style={videoStyle}
          />
          {isLoading && (
            <ActivityIndicator
              style={{
                position: 'absolute',
                alignSelf: 'center',
                top: '45%',
              }}
            />
          )}
        </View>
      );
    }

    return (
      <Video
        source={{ uri }}
        controls={false}
        resizeMode="contain"
        paused={false}
        style={{
          width: '100%',
          minHeight: (screenWidth / 16) * 9,
        }}
      />
    );
  };
};

const createCustomTextRenderer = (variant: string) => {
  return (props: InternalRendererProps<any>) => {
    const { accessibility } = usePreferencesContext();
    const { fontSizes } = useTheme();
    const tnode = props.tnode;

    const isTextNode = tnode.type === 'text';
    const originalText = isTextNode ? (tnode.data ?? '') : null;

    const spacedText =
      isTextNode && accessibility?.wordSpacing
        ? originalText.split(' ').join(' '.repeat(fontSizes.md * 0.16))
        : originalText;

    const dynamicStyle = {
      fontSize: fontSizes.md,
      ...(accessibility?.letterSpacing &&
        accessibility.fontSize && {
          letterSpacing:
            calculateValueOfPercentage(accessibility.fontSize, fontSizes.md) *
            0.12,
        }),
      ...(accessibility?.lineHeight &&
        accessibility.fontSize && {
          lineHeight:
            calculateValueOfPercentage(accessibility.fontSize, fontSizes.md) *
            1.5,
        }),
      ...(accessibility?.paragraphSpacing &&
        accessibility.fontSize &&
        variant !== 'cta' && {
          marginBottom:
            calculateValueOfPercentage(accessibility.fontSize, fontSizes.md) *
            2,
        }),
    };

    // "Montserrat" names no font file on Android, which falls back to
    // Roboto: strip it so Text resolves the bundled Montserrat file by weight
    const style: TextStyle = { ...(StyleSheet.flatten(props.style) ?? {}) };
    delete style.fontFamily;

    return (
      <Text selectable={variant !== 'onboarding'} style={[style, dynamicStyle]}>
        {isTextNode ? spacedText : <TNodeChildrenRenderer tnode={tnode} />}
      </Text>
    );
  };
};

type HtmlViewProps = {
  props: RenderHTMLProps;
  variant: string;
};

export const wrapText = (html: string): string => {
  if (!html) return '';

  const dom = parseDocument(html);

  const INLINE_TAGS = new Set(['span', 'b', 'strong', 'i', 'em', 'a']);

  const walk = (nodes: ChildNode[], parentTag: string | null = null) => {
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];

      if (node.type === 'text') {
        const content = (node as domText).data ?? '';
        const hasContent = content.trim().length > 0;
        const isSafeToWrap = hasContent && !INLINE_TAGS.has(parentTag ?? '');

        if (isSafeToWrap) {
          const span = new Element('span', {});
          span.children = [new domText(content)];
          replaceElement(node, span);
        }
      } else if (
        node.type === 'tag' &&
        (node as Element).name &&
        (node as Element).name.match(/^(strong|b)$/)
      ) {
        const el = node as Element;
        const siblings = (el.parent as Element)?.children ?? [];

        const prev = siblings[i - 1];
        const next = siblings[i + 1];

        const isTextNode = (n: ChildNode) => n?.type === 'text';
        const isInlineTag = (n: ChildNode) =>
          n?.type === 'tag' && INLINE_TAGS.has((n as Element).name);

        if (isTextNode(prev) || isInlineTag(prev)) {
          const firstChild = el.children[0];
          if (firstChild?.type === 'text') {
            const txt = firstChild as domText;
            if (!txt.data.startsWith(' ')) {
              txt.data = ' ' + txt.data;
            }
          }
        }

        if (isTextNode(next) || isInlineTag(next)) {
          const lastChild = el.children[el.children.length - 1];
          if (lastChild?.type === 'text') {
            const txt = lastChild as domText;
            if (!txt.data.endsWith(' ')) {
              txt.data = txt.data + ' ';
            }
          }
        }
      }

      if (hasChildren(node)) {
        const currentTag = (node as Element).name ?? null;
        walk((node as Element).children as ChildNode[], currentTag);
      }
    }
  };

  walk((dom as Document).children as ChildNode[]);
  return domToHtml(dom);
};

const HTML_SYSTEM_FONTS = [
  'Montserrat',
  'Montserrat-Regular',
  'Montserrat-Italic',
  'Montserrat-Medium',
  'Montserrat-SemiBold',
  'Montserrat-Bold',
  'Montserrat-BoldItalic',
];

export const HtmlView = ({ variant, props }: HtmlViewProps) => {
  const { colors, palettes, spacing, fontSizes, fontFamilies } = useTheme();
  const { width } = useWindowDimensions();
  const styles = useStylesheet(createStyles);
  const { isLarge, scale } = useTextScale();
  const bodyFace = useMemo(
    () => resolveFontFace(fontFamilies.body, '400', false),
    [fontFamilies.body],
  );
  // Links and headings are drawn by the library, not by the renderers
  // below, so they get the in-app text size here
  const scaled = <T extends object>(style: T & { fontSize?: number }) => ({
    ...style,
    fontSize: (style.fontSize ?? fontSizes.md) * scale,
  });

  // Text nodes go through the text renderer above, in the app's text
  // variant and size, only when they sit in an element of their own
  const wrapsText =
    variant === 'longProse' ||
    variant === 'prose' ||
    variant === 'onboarding' ||
    (variant === 'cta' && isLarge);
  const processedSource = wrapsText
    ? {
        ...props.source,
        html:
          'html' in props.source && props.source.html
            ? wrapText(props.source.html)
            : '',
      }
    : undefined;

  // List bullets and numbers are drawn by the library: when the text goes
  // through the text renderer, they take its size and line height, so the
  // marker sits on the first line at every text size
  const renderersProps = useMemo(() => {
    if (!wrapsText) return undefined;
    const markerTextStyle = {
      ...bodyFace,
      fontSize: fontSizes.md * scale,
      lineHeight: fontSizes.md * 1.5 * scale,
    };
    return {
      ul: { markerTextStyle, enableDynamicMarkerBoxWidth: true },
      ol: { markerTextStyle, enableDynamicMarkerBoxWidth: true },
    };
  }, [wrapsText, bodyFace, fontSizes.md, scale]);

  const renderers = useMemo(
    () => ({
      text: createCustomTextRenderer(variant),
      span: createCustomTextRenderer(variant),
      b: createCustomTextRenderer(variant),
      strong: createCustomTextRenderer(variant),
      i: createCustomTextRenderer(variant),
      em: createCustomTextRenderer(variant),
      p: createCustomTextRenderer(variant),
      img: createCustomImageRenderer(variant),
      video: createCustomVideoRenderer(variant),
    }),
    [variant],
  );

  return (
    <RenderHTML
      contentWidth={width}
      defaultTextProps={{
        selectable: variant !== 'onboarding',
        selectionColor: palettes.secondary[600],
      }}
      systemFonts={HTML_SYSTEM_FONTS}
      {...props}
      source={processedSource ?? props.source}
      baseStyle={{
        padding: spacing[4],
        color: colors.prose,
        fontFamily: bodyFace.fontFamily ?? 'Montserrat-Regular',
        fontSize: fontSizes.md,
        ...(props.baseStyle ?? {}),
      }}
      tagsStyles={{
        p: styles.paragraph,
        b: styles.bold,
        img: styles.image,
        a: scaled(styles.link),
        h1: scaled(styles.h1),
        h2: scaled(styles.h2),
        h3: scaled(styles.h3),
        h4: scaled(styles.h4),
        h5: scaled(styles.h5),
        h6: scaled(styles.h6),
      }}
      ignoredStyles={
        variant === 'onboarding'
          ? ['fontFamily', 'color', 'backgroundColor']
          : ['fontFamily', 'color', 'backgroundColor', 'width', 'height']
      }
      enableExperimentalBRCollapsing
      enableExperimentalGhostLinesPrevention
      enableCSSInlineProcessing
      renderers={renderers}
      renderersProps={{ ...renderersProps, ...props.renderersProps }}
      customHTMLElementModels={customHTMLElementModels}
    />
  );
};

const createStyles = ({
  spacing,
  fontFamilies,
  fontWeights,
  fontSizes,
}: Theme) => {
  const semiboldBody = resolveFontFace(
    fontFamilies.body,
    fontWeights.semibold,
    false,
  );
  const boldHeading = resolveFontFace(
    fontFamilies.heading,
    fontWeights.bold,
    false,
  );
  const semiboldHeading = resolveFontFace(
    fontFamilies.heading,
    fontWeights.semibold,
    false,
  );
  return StyleSheet.create({
    paragraph: { marginBottom: spacing[0], marginTop: spacing[3] },
    bold: { ...semiboldBody },
    image: {
      width: '50%',
      justifyContent: 'flex-start',
    },
    link: {
      textDecorationLine: 'underline',
    },
    h1: {
      fontSize: fontSizes['2xl'],
      ...boldHeading,
      marginTop: spacing[4],
      marginBottom: spacing[2],
    },
    h2: {
      fontSize: fontSizes.xl,
      ...boldHeading,
      marginTop: spacing[4],
      marginBottom: spacing[2],
    },
    h3: {
      fontSize: fontSizes.lg,
      ...semiboldHeading,
      marginTop: spacing[3],
      marginBottom: spacing[1],
    },
    h4: {
      fontSize: fontSizes.md,
      ...semiboldHeading,
      marginTop: spacing[3],
      marginBottom: spacing[1],
    },
    h5: {
      fontSize: fontSizes.sm,
      ...semiboldHeading,
      marginTop: spacing[2],
      marginBottom: spacing[1],
    },
    h6: {
      fontSize: fontSizes.xs,
      ...semiboldHeading,
      marginTop: spacing[2],
      marginBottom: spacing[1],
    },
  });
};
