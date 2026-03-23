// types/expo-router.d.ts
import "expo-router";

declare module "expo-router" {
  export interface TabsScreenOptions {
    badgeConfig?: {
      count: number;
      bg: string;
      text: string;
    };
  }
}
