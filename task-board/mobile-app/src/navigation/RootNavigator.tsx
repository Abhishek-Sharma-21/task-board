import React from 'react';
import {
  createNavigationContainerRef,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Bell, Folder, Home, Sparkles, User } from 'lucide-react-native';
import { useAuthStore } from '../store/auth.store';
import { useWorkspaceStore } from '../store/workspace.store';
import { useTheme } from '../theme/ThemeContext';
import type { AppStackParamList, AuthStackParamList, MainTabParamList } from './types';

import { SplashScreen } from '../screens/SplashScreen';
import { SignInScreen } from '../screens/SignInScreen';
import { CreateAccountScreen } from '../screens/CreateAccountScreen';
import { ForgotPasswordScreen } from '../screens/ForgotPasswordScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { ProjectsScreen } from '../screens/ProjectsScreen';
import { ProjectDetailsScreen } from '../screens/ProjectDetailsScreen';
import { TaskDetailsScreen } from '../screens/TaskDetailsScreen';
import { CreateProjectScreen } from '../screens/CreateProjectScreen';
import { AddMemberScreen } from '../screens/AddMemberScreen';
import { AddOrganizationMemberScreen } from '../screens/AddOrganizationMemberScreen';
import { AddPersonalMemberScreen } from '../screens/AddPersonalMemberScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { CalendarScreen } from '../screens/CalendarScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { NotificationSettingsScreen } from '../screens/NotificationSettingsScreen';
import { MyProfileScreen } from '../screens/MyProfileScreen';
import { AiAssistantScreen } from '../screens/AiAssistantScreen';

const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const AppStack = createNativeStackNavigator<AppStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

export const navigationRef = createNavigationContainerRef<AppStackParamList>();

export async function navigateToNotification(
  data: Record<string, unknown>,
): Promise<void> {
  if (!navigationRef.isReady()) return;

  const actionUrl =
    typeof data.actionUrl === 'string' ? data.actionUrl : '';
  let actionPath = actionUrl;
  try {
    actionPath = new URL(actionUrl, 'https://taskboard.local').pathname;
  } catch {
    actionPath = actionUrl;
  }

  const taskFromPath = actionPath.match(/\/projects\/[^/]+\/tasks\/([^/]+)/);
  const taskId =
    typeof data.taskId === 'string' ? data.taskId : taskFromPath?.[1];
  const projectFromPath = actionPath.match(
    /\/projects\/([^/]+)(?:\/board)?\/?$/,
  );
  const projectId =
    typeof data.projectId === 'string'
      ? data.projectId
      : projectFromPath?.[1];
  const organizationFromPath = actionPath.match(/\/organizations\/([^/]+)/);
  const organizationId =
    typeof data.organizationId === 'string'
      ? data.organizationId
      : organizationFromPath?.[1];

  if (
    organizationId &&
    useWorkspaceStore.getState().activeWorkspaceId !== organizationId
  ) {
    await useWorkspaceStore.getState().selectWorkspace(organizationId);
  }

  if (taskId) {
    navigationRef.navigate('TaskDetails', { taskId });
    return;
  }

  if (projectId) {
    navigationRef.navigate('ProjectDetails', { projectId });
    return;
  }

  if (organizationId) {
    navigationRef.navigate('MainTabs', { screen: 'Projects' });
  }
}

function MainTabs() {
  const unreadCount = useWorkspaceStore((s) => s.unreadCount);
  const { colors } = useTheme();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
          marginBottom: 2,
        },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 62,
          paddingTop: 6,
          paddingBottom: 8,
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarIcon: ({ color, size }) => <Home size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="Projects"
        component={ProjectsScreen}
        options={{
          tabBarIcon: ({ color, size }) => <Folder size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="AiAssistant"
        component={AiAssistantScreen}
        options={{
          title: 'AI Assistant',
          tabBarIcon: ({ color, size }) => <Sparkles size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{
          tabBarBadge: unreadCount > 0 ? unreadCount : undefined,
          tabBarBadgeStyle: { backgroundColor: colors.primary, fontSize: 10 },
          tabBarIcon: ({ color, size }) => <Bell size={size - 2} color={color} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarIcon: ({ color, size }) => <User size={size - 2} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

function AuthNavigator() {
  const hasSeenSplash = useAuthStore((s) => s.hasSeenSplash);

  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false }}>
      {!hasSeenSplash ? (
        <AuthStack.Screen name="Splash" component={SplashScreen} />
      ) : (
        <>
          <AuthStack.Screen name="SignIn" component={SignInScreen} />
          <AuthStack.Screen name="CreateAccount" component={CreateAccountScreen} />
          <AuthStack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        </>
      )}
    </AuthStack.Navigator>
  );
}

function AppNavigator() {
  return (
    <AppStack.Navigator screenOptions={{ headerShown: false }}>
      <AppStack.Screen name="MainTabs" component={MainTabs} />
      <AppStack.Screen name="ProjectDetails" component={ProjectDetailsScreen} />
      <AppStack.Screen name="TaskDetails" component={TaskDetailsScreen} />
      <AppStack.Screen name="CreateProject" component={CreateProjectScreen} />
      <AppStack.Screen name="AddMember" component={AddMemberScreen} />
      <AppStack.Screen name="AddOrganizationMember" component={AddOrganizationMemberScreen} />
      <AppStack.Screen name="AddPersonalMember" component={AddPersonalMemberScreen} />
      <AppStack.Screen name="Calendar" component={CalendarScreen} />
      <AppStack.Screen name="Settings" component={SettingsScreen} />
      <AppStack.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
      <AppStack.Screen name="MyProfile" component={MyProfileScreen} />
    </AppStack.Navigator>
  );
}

export function RootNavigator() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const user = useAuthStore((s) => s.user);
  const isAuthenticated = Boolean(accessToken && user);

  return (
    <NavigationContainer ref={navigationRef}>
      {isAuthenticated ? <AppNavigator /> : <AuthNavigator />}
    </NavigationContainer>
  );
}
