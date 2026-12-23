import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { colors, shadows, spacing } from '../../../theme';

const promoRefundImg = require('../../../../assets/vanminh/vm-banner-2.webp');
const promoGlobalImg = require('../../../../assets/vanminh/vm-banner-3.webp');
const promoOversizedImg = require('../../../../assets/vanminh/vm-banner-4.webp');

interface PromoBannerProps {
  onPressPromo?: () => void;
}

const PROMO_SLIDES = [
  {
    id: 'p1',
    image: promoRefundImg,
    title: 'Nhận 100% cước hoàn vận chuyển',
  },
  {
    id: 'p2',
    image: promoGlobalImg,
    title: 'Cùng Bưu Chính Văn Minh kết nối mọi miền',
  },
  {
    id: 'p3',
    image: promoOversizedImg,
    title: 'Cỡ nào cũng giao - Luôn luôn đảm bảo',
  },
];

export function PromoBanner({ onPressPromo }: PromoBannerProps): React.JSX.Element {
  const [activeIndex, setActiveIndex] = useState(0);
  const [cardWidth, setCardWidth] = useState(0);
  const activeIndexRef = useRef(0);
  const scrollRef = useRef<ScrollView>(null);

  const scrollToSlide = useCallback((index: number, animated = true) => {
    activeIndexRef.current = index;
    setActiveIndex(index);
    scrollRef.current?.scrollTo({ x: index * cardWidth, animated });
  }, [cardWidth]);

  useEffect(() => {
    if (!cardWidth) return;

    scrollToSlide(activeIndexRef.current, false);
    const timer = setInterval(() => {
      scrollToSlide((activeIndexRef.current + 1) % PROMO_SLIDES.length);
    }, 4000);

    return () => clearInterval(timer);
  }, [cardWidth, scrollToSlide]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!cardWidth) return;

    const scrollPosition = event.nativeEvent.contentOffset.x;
    const index = Math.round(scrollPosition / cardWidth);
    if (index >= 0 && index < PROMO_SLIDES.length && index !== activeIndexRef.current) {
      activeIndexRef.current = index;
      setActiveIndex(index);
    }
  };

  return (
    <View style={styles.container}>
      {/* SWIPEABLE CAROUSEL SCROLLVIEW */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        onLayout={(event) => setCardWidth(event.nativeEvent.layout.width)}
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        decelerationRate="fast"
        snapToInterval={cardWidth || undefined}
        snapToAlignment="center"
      >
        {cardWidth > 0 && PROMO_SLIDES.map((slide) => (
          <TouchableOpacity
            key={slide.id}
            activeOpacity={0.92}
            accessibilityRole="button"
            accessibilityLabel={slide.title}
            style={[styles.bannerCard, { width: cardWidth, height: cardWidth / 2.3 }]}
            onPress={onPressPromo}
          >
            <Image
              source={slide.image}
              style={styles.bannerImage}
              resizeMode="cover"
            />
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* DYNAMIC CAROUSEL INDICATOR DOTS */}
      <View style={styles.dotsRow}>
        {PROMO_SLIDES.map((slide, idx) => (
          <TouchableOpacity
            key={slide.id}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel={`Xem ưu đãi ${idx + 1}: ${slide.title}`}
            accessibilityState={{ selected: activeIndex === idx }}
            onPress={() => scrollToSlide(idx)}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <View
              style={[
                styles.dot,
                activeIndex === idx ? styles.activeDot : null,
              ]}
            />
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing.lg,
    marginTop: spacing.lg,
  },
  bannerCard: {
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...shadows.sm,
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm + 2,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
  },
  activeDot: {
    width: 18,
    backgroundColor: colors.primary,
  },
});
