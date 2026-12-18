import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Splash: undefined;
  SignIn: undefined;
  CreateAccount: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Projects: undefined;
  // AI Assistant: disabled for now (feature planned for a future release).
  // To re-enable: restore `AiAssistant: undefined;` here and the Tab.Screen
  // in RootNavigator.tsx — AiAssistantScreen.tsx is kept intact.
  Notifications: undefined;
  Profile: undefined;
};

export type AppStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  ProjectDetails: { projectId: string };
  TaskDetails: { taskId: string };
  CreateProject: undefined;
  AddMember: { projectId?: string; existingMemberIds?: string[] } | undefined;
  AddOrganizationMember: { organizationId: string; existingMemberIds?: string[] } | undefined;
  AddPersonalMember: undefined;
  Calendar: undefined;
  Settings: undefined;
  NotificationSettings: undefined;
  MyProfile: undefined;
};
