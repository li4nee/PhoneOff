export type RootStackParamList = {
  Onboarding: undefined;
  Home: undefined;
  AppPicker: {from: 'onboarding' | 'home' | 'settings'};
  Active: undefined;
  Complete: {summary: string; totalLabel?: string; appsOff?: number};
  BlockingHelp: undefined;
  Settings: undefined;
  Permissions: undefined;
};
