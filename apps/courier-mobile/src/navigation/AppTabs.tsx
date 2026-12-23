import React from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { AppTabsParamList } from './types';
import { HomeScreen } from '../screens/home/HomeScreen';
import { CourierMapScreen } from '../screens/map/CourierMapScreen';
import { ScanScreen } from '../screens/scan/ScanScreen';
import { ChatScreen } from '../screens/chat/ChatScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { theme } from '../theme';

function SafeCourierMapScreen(): React.JSX.Element {
  return (
    <ErrorBoundary fallbackTitle="Bản đồ tuyến giao nhận">
      <CourierMapScreen />
    </ErrorBoundary>
  );
}

const Tab = createBottomTabNavigator<AppTabsParamList>();

function renderTabIcon(
  routeName: keyof AppTabsParamList,
  focused: boolean,
  color: string,
  size: number,
): React.JSX.Element {
  if (routeName === 'Tasks') {
    return (
      <Ionicons
        name={focused ? 'grid' : 'grid-outline'}
        size={size}
        color={color}
      />
    );
  }

  if (routeName === 'Map') {
    return (
      <Ionicons
        name={focused ? 'map' : 'map-outline'}
        size={size}
        color={color}
      />
    );
  }

  if (routeName === 'Scan') {
    return (
      <View style={styles.scanIconShell}>
        <Ionicons name="scan" size={22} color={theme.colors.textInverse} />
      </View>
    );
  }

  if (routeName === 'Chat') {
    return (
      <Ionicons
        name={focused ? 'chatbubble-ellipses' : 'chatbubble-ellipses-outline'}
        size={size}
        color={color}
      />
    );
  }

  return (
    <Ionicons
      name={focused ? 'person-circle' : 'person-circle-outline'}
      size={size}
      color={color}
    />
  );
}

export function AppTabs(): React.JSX.Element {
  const { bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const extraLabelHeight = Math.ceil(16 * Math.max(0, fontScale - 1));

  return (
    <Tab.Navigator
      initialRouteName="Tasks"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: [
          styles.tabBar,
          { height: 80 + bottom + extraLabelHeight, paddingBottom: 6 + bottom },
        ],
        tabBarLabelStyle: styles.tabLabel,
        tabBarIconStyle: styles.tabIcon,
        tabBarIcon: ({ color, focused }) =>
          renderTabIcon(route.name, focused, color, 23),
      })}
    >
      <Tab.Screen
        name="Tasks"
        component={HomeScreen}
        options={{ tabBarLabel: 'Nhiệm vụ' }}
      />
      <Tab.Screen
        name="Map"
        component={SafeCourierMapScreen}
        options={{ tabBarLabel: 'Bản đồ' }}
      />
      <Tab.Screen
        name="Scan"
        component={ScanScreen}
        options={{
          tabBarLabel: 'Quét mã',
          tabBarAccessibilityLabel: 'Tab Quét mã',
          tabBarButtonTestID: 'tab-scan',
        }}
      />
      <Tab.Screen
        name="Chat"
        component={ChatScreen}
        options={{ tabBarLabel: 'Chat' }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ tabBarLabel: 'Cá nhân' }}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    ...theme.components.bottomTab,
    borderTopWidth: 0,
    paddingTop: 6,
  },
  tabIcon: {
    width: 38,
    height: 38,
  },
  tabLabel: {
    ...theme.typography.tabLabel,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 1,
  },
  scanIconShell: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.primary,
    ...theme.shadow.md,
  },
});
