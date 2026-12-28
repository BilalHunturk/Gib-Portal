import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import React from "react";

import type { GibDocument } from "../models/gibDocument";
import type { Visit } from "../modules/agenda/agenda.types";
import type { InvoicePrefill } from "../modules/treatment/invoicePrefill";
import { InvoiceListScreen } from "../screens/InvoiceListScreen";
import { AgendaScreen, AgendaTarget } from "../screens/agenda/AgendaScreen";
import { DocumentsScreen, DocumentsTarget } from "../screens/documents/DocumentsScreen";
import { FirmListScreen } from "../screens/firms/FirmListScreen";
import { HomeScreen } from "../screens/home/HomeScreen";
import { GibGate, useGib } from "../session/GibSession";
import { ErrorBoundary, colors } from "../ui";
import type { RootStackParamList } from "./AppNavigator";
import { MenuButton } from "./MenuButton";
import { TabIcon } from "./TabIcon";

export type TabParamList = {
  Home: undefined;
  Agenda: { target: AgendaTarget } | undefined;
  Firms: undefined;
  Documents: { target: DocumentsTarget } | undefined;
  Invoices: undefined;
};

const Tab = createBottomTabNavigator<TabParamList>();

type Props = {
  /** Fatura ekranında oluşan ya da değişen taslak; listeye işlenir. */
  changedDocument: GibDocument | null;
  /** Artınca fatura listesi GİB'den yenilenir. */
  listVersion: number;
  onCutInvoice: (formId: string, open: (params: { prefill: InvoicePrefill; formId: string }) => void) => void;
  /** Ajandadaki kaydın Ek-1 formu. */
  onOpenVisitForm: (visit: Visit) => void;
};

export function MainTabs({ changedDocument, listVersion, onCutInvoice, onOpenVisitForm }: Props) {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { gib, requireGib } = useGib();

  const openPlan = (planId: string) => navigation.navigate("PlanEditor", { planId });
  const openOffer = (offerId: string) => navigation.navigate("Offer", { offerId });
  const editForm = (formId: string) => navigation.navigate("TreatmentForm", { formId });
  const openSigned = (formId: string) => navigation.navigate("TreatmentSign", { formId });
  const newForm = () => navigation.navigate("TreatmentForm");

  return (
    <Tab.Navigator
      backBehavior="initialRoute"
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: "700" },
        // Beş sekme dar ekrana sığsın; büyük yazıda adlar kesiliyordu.
        tabBarAllowFontScaling: false,
        tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
      }}
      // Bir sekme hata verirse diğerleri çalışmaya devam eder.
      screenLayout={({ children }) => <ErrorBoundary>{children}</ErrorBoundary>}
    >
      <Tab.Screen
        name="Home"
        options={{ title: "Ana sayfa", tabBarIcon: ({ color }) => <TabIcon name="home" color={color} /> }}
      >
        {({ navigation: tabs }) => (
          <HomeScreen
            onNewForm={newForm}
            onNewInvoice={() => requireGib(() => navigation.navigate("InvoiceDraft"))}
            onOpenForm={(form) => (form.status === "draft" ? editForm(form.id) : openSigned(form.id))}
            onOpenForms={(filter) => tabs.navigate("Documents", { target: { section: "forms", filter, key: Date.now() } })}
            onOpenPlan={openPlan}
            onOpenOffer={openOffer}
            onOpenProfile={() => navigation.navigate("FirmProfile")}
            onOpenAgenda={(waiting) => tabs.navigate("Agenda", { target: { waiting, key: Date.now() } })}
            onOpenVisit={(visitId) => tabs.navigate("Agenda", { target: { waiting: false, visitId, key: Date.now() } })}
          />
        )}
      </Tab.Screen>
      <Tab.Screen
        name="Agenda"
        options={{ title: "Ajanda", tabBarIcon: ({ color }) => <TabIcon name="agenda" color={color} /> }}
      >
        {({ route }) => (
          <AgendaScreen
            target={route.params?.target}
            onOpenFirm={(firmId) => navigation.navigate("Firm", { firmId })}
            onOpenForm={onOpenVisitForm}
          />
        )}
      </Tab.Screen>
      <Tab.Screen
        name="Firms"
        options={{ title: "Firmalar", tabBarIcon: ({ color }) => <TabIcon name="firms" color={color} /> }}
      >
        {() => <FirmListScreen onOpenFirm={(firmId) => navigation.navigate("Firm", { firmId })} />}
      </Tab.Screen>
      <Tab.Screen
        name="Documents"
        options={{ title: "Belgeler", tabBarIcon: ({ color }) => <TabIcon name="documents" color={color} /> }}
      >
        {({ route }) => (
          <DocumentsScreen
            target={route.params?.target}
            onNewForm={newForm}
            onEditDraft={editForm}
            onOpenSigned={openSigned}
            onCutInvoice={(formId) => onCutInvoice(formId, (params) => navigation.navigate("InvoiceDraft", params))}
            onCopy={(formId, mode) => navigation.navigate("TreatmentForm", { copyFromId: formId, copyMode: mode })}
            onOpenPlan={openPlan}
            onOpenOffer={openOffer}
          />
        )}
      </Tab.Screen>
      <Tab.Screen
        name="Invoices"
        options={{ title: "Faturalar", tabBarIcon: ({ color }) => <TabIcon name="invoices" color={color} /> }}
      >
        {() => (
          <GibGate corner={<MenuButton />}>
            <InvoiceListScreen
              gib={gib}
              onCreateDraft={() => requireGib(() => navigation.navigate("InvoiceDraft"))}
              onRepeatInvoice={(buyer) => navigation.navigate("InvoiceDraft", { repeatBuyer: buyer })}
              onEditDraft={(edit) => navigation.navigate("InvoiceDraft", { edit })}
              changedDocument={changedDocument}
              listVersion={listVersion}
            />
          </GibGate>
        )}
      </Tab.Screen>
    </Tab.Navigator>
  );
}
