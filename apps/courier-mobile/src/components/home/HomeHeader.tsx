import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { theme } from '../../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

interface HomeHeaderProps {
  greeting: string;
  userName: string;
  hubName: string;
  notificationCount?: number;
  onPressQr?: () => void;
  onPressNotification?: () => void;
}

function HeaderIconButton({
  icon,
  onPress,
  badgeCount,
}: {
  icon: IconName;
  onPress?: () => void;
  badgeCount?: number;
}): React.JSX.Element {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.iconBtn, pressed && styles.iconBtnPressed]}
      hitSlop={8}
    >
      <Ionicons name={icon} size={20} color="#FFFFFF" />
      {badgeCount && badgeCount > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>
            {badgeCount > 99 ? '99+' : badgeCount}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function HomeHeader({
  greeting,
  userName,
  hubName,
  notificationCount,
  onPressQr,
  onPressNotification,
}: HomeHeaderProps): React.JSX.Element {
  return (
    <View style={styles.container}>
      <View style={styles.content}>
        <View style={styles.topRow}>
          <View style={styles.welcomeBlock}>
            <Text style={styles.greeting}>{greeting}</Text>
            <Text numberOfLines={1} style={styles.userName}>
              {userName}
            </Text>
            <Text numberOfLines={1} style={styles.hubName}>
              {hubName}
            </Text>
          </View>

          <View style={styles.actionsRow}>
            <HeaderIconButton icon="qr-code-outline" onPress={onPressQr} />
            <HeaderIconButton
              icon="notifications-outline"
              onPress={onPressNotification}
              badgeCount={notificationCount}
            />
          </View>
        </View>

        <View style={styles.metaRow}>
          <View style={styles.statusPill}>
            <Ionicons name="navigate-outline" size={14} color="#FFDB4D" />
            <Text style={styles.statusText}>Sẵn sàng giao nhận</Text>
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
    backgroundColor: '#00674B',
    overflow: 'hidden',
    minHeight: 168,
    ...theme.shadow.md,
  },
  content: {
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.lg,
    paddingBottom: theme.spacing.xl,
    justifyContent: 'space-between',
    minHeight: 168,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: theme.spacing.sm,
  },
  welcomeBlock: {
    flex: 1,
    paddingRight: theme.spacing.sm,
  },
  greeting: {
    ...theme.typography.body.md,
    color: '#D1FAE5',
  },
  userName: {
    ...theme.typography.title.sm,
    color: theme.colors.textInverse,
    marginTop: 2,
  },
  hubName: {
    ...theme.typography.caption.md,
    color: '#A7F3D0',
    marginTop: theme.spacing.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.xs,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    backgroundColor: '#EF4444',
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  iconBtnPressed: {
    opacity: 0.85,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'flex-start',
    marginTop: theme.spacing.md,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: theme.radius.pill,
    backgroundColor: 'rgba(21, 36, 28, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(254, 232, 0, 0.45)',
    paddingHorizontal: theme.spacing.sm,
    paddingVertical: 6,
  },
  statusText: {
    ...theme.typography.caption.md,
    color: '#FFFDE7',
    fontWeight: '600',
  },
});
