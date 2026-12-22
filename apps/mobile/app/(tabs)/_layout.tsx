import React from "react";
import { Tabs } from "expo-router";
import { Grid2X2, House, UserRound } from "lucide-react-native";
import { RequireAuth } from "../../components/RequireAuth";
import { colors } from "../../constants/theme";

export default function TabsLayout() {
  return (
    <RequireAuth>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.coralDeep,
          tabBarInactiveTintColor: colors.muted,
          tabBarStyle: {
            backgroundColor: colors.surface,
            borderTopColor: colors.line,
            height: 64,
            paddingBottom: 8,
            paddingTop: 6
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" }
        }}
      >
        <Tabs.Screen
          name="home"
          options={{
            title: "Beranda",
            tabBarIcon: ({ color, size }) => <House size={size} color={color} />
          }}
        />
        <Tabs.Screen
          name="tools"
          options={{
            title: "Alat",
            tabBarIcon: ({ color, size }) => <Grid2X2 size={size} color={color} />
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            title: "Profil",
            tabBarIcon: ({ color, size }) => <UserRound size={size} color={color} />
          }}
        />
      </Tabs>
    </RequireAuth>
  );
}
