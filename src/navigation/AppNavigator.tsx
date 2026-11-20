import React, { useMemo } from "react";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { LoginScreen } from "../screens/LoginScreen";
import { InvoiceListScreen } from "../screens/InvoiceListScreen";
import { InvoiceDraftScreen } from "../screens/InvoiceDraftScreen";
import { GibService } from "../services/gib";
import { FirmProfileScreen } from "../screens/treatment/FirmProfileScreen";
import { TreatmentFormScreen } from "../screens/treatment/TreatmentFormScreen";
import { TreatmentSignScreen } from "../screens/treatment/TreatmentSignScreen";

export type RootStackParamList = {
  Login: undefined;
  InvoiceList: undefined;
  InvoiceDraft: undefined;
  FirmProfile: undefined;
  TreatmentForm: { formId?: string } | undefined;
  TreatmentSign: { formId: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

type Props = {
  gib: GibService;
  loggedIn: boolean;
  autoLoginFailed: boolean;
  onLoggedIn: () => void;
  onLogout: () => void;
};

export function AppNavigator({
  gib,
  loggedIn,
  autoLoginFailed,
  onLoggedIn,
  onLogout,
}: Props) {
  const linking = useMemo(
    () => ({
      prefixes: ["gibportal://", "https://gibportal.example.com"],
      config: {
        screens: {
          Login: "login",
          InvoiceList: "invoices",
          InvoiceDraft: "draft",
          FirmProfile: "firm-profile",
          TreatmentForm: "treatment-form",
        },
      },
    }),
    []
  );

  return (
    <SafeAreaProvider>
      <NavigationContainer
        linking={linking}
        theme={{
          ...DefaultTheme,
          colors: {
            ...DefaultTheme.colors,
            background: "#f4f6f8",
          },
        }}
      >
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {!loggedIn ? (
            <Stack.Screen name="Login">
              {() => (
                <LoginScreen
                  gib={gib}
                  onLoggedIn={onLoggedIn}
                  autoLoginFailed={autoLoginFailed}
                />
              )}
            </Stack.Screen>
          ) : (
            <>
              <Stack.Screen name="InvoiceList">
                {({ navigation }) => (
                  <InvoiceListScreen
                    gib={gib}
                    onLogout={() => {
                      onLogout();
                    }}
                    onCreateDraft={() => navigation.navigate("InvoiceDraft")}
                  />
                )}
              </Stack.Screen>
              <Stack.Screen name="InvoiceDraft">
                {({ navigation }) => (
                  <InvoiceDraftScreen gib={gib} onBack={() => navigation.goBack()} />
                )}
              </Stack.Screen>
              <Stack.Screen name="FirmProfile">
                {({ navigation }) => <FirmProfileScreen onBack={() => navigation.goBack()} />}
              </Stack.Screen>
              <Stack.Screen name="TreatmentForm">
                {({ navigation, route }) => (
                  <TreatmentFormScreen
                    gib={gib}
                    formId={route.params?.formId}
                    onBack={() => navigation.goBack()}
                    onOpenProfile={() => navigation.navigate("FirmProfile")}
                    onGoSign={(formId) => navigation.replace("TreatmentSign", { formId })}
                  />
                )}
              </Stack.Screen>
              <Stack.Screen name="TreatmentSign">
                {({ navigation, route }) => (
                  <TreatmentSignScreen
                    formId={route.params.formId}
                    onEdit={() => navigation.replace("TreatmentForm", { formId: route.params.formId })}
                    onCutInvoice={() => navigation.navigate("InvoiceDraft")}
                    onDone={() => navigation.goBack()}
                  />
                )}
              </Stack.Screen>
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
