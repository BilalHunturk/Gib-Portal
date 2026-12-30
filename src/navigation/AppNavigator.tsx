import React, { useCallback, useMemo, useRef, useState } from "react";
import { NavigationContainer, DefaultTheme, LinkingOptions, NavigatorScreenParams, useFocusEffect } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";

import { InvoiceDraftScreen } from "../screens/InvoiceDraftScreen";
import { BankInfoScreen } from "../screens/BankInfoScreen";
import type { GibDocument } from "../models/gibDocument";
import type { DraftEditTarget } from "../screens/invoice-draft/domain/draftEdit";
import { WithExpiredBar, useGib } from "../session/GibSession";
import { Button, ErrorBoundary, colors, spacing } from "../ui";
import { FirmProfileScreen } from "../screens/treatment/FirmProfileScreen";
import { TreatmentFormScreen } from "../screens/treatment/TreatmentFormScreen";
import { TreatmentSignScreen } from "../screens/treatment/TreatmentSignScreen";
import { DriveBackupScreen } from "../screens/treatment/DriveBackupScreen";
import { FirmScreen } from "../screens/firms/FirmScreen";
import { AgendaSettingsScreen } from "../screens/agenda/AgendaSettingsScreen";
import { visitFormTarget } from "../modules/agenda/visitForm";
import { PlanEditorScreen } from "../screens/plan/PlanEditorScreen";
import { OfferScreen } from "../screens/offer/OfferScreen";
import { OfferTextScreen } from "../screens/offer/OfferTextScreen";
import { startOffer } from "../modules/offer/newOffer";
import { startPlan } from "../modules/plan/newPlan";
import { skipSetup } from "../modules/treatment/setup";
import type { TreatmentForm } from "../modules/treatment/treatment.types";
import { MainTabs, TabParamList } from "./MainTabs";
import type { SavedBuyer } from "../modules/buyers/buyer.types";
import { CustomerDraft, customerFromBuyer } from "../modules/treatment/customer";
import { linkInvoice } from "../modules/treatment/formRules";
import { savedBuyerForForm } from "../modules/treatment/formBuyer";
import { InvoicePrefill, buildInvoicePrefill, buyerForInvoice } from "../modules/treatment/invoicePrefill";
import { getFirmProfile, getForm, saveForm } from "../modules/treatment/treatmentDb";
import { Alert, Text, View } from "react-native";

export type RootStackParamList = {
  Setup: undefined;
  Main: NavigatorScreenParams<TabParamList> | undefined;
  InvoiceDraft:
    | { prefill?: InvoicePrefill; repeatBuyer?: SavedBuyer; formId?: string; edit?: DraftEditTarget }
    | undefined;
  FirmProfile: undefined;
  TreatmentForm:
    | { formId?: string; copyFromId?: string; copyMode?: "copy" | "correction"; customer?: CustomerDraft; visitId?: string }
    | undefined;
  TreatmentSign: { formId: string };
  DriveBackup: undefined;
  BankInfo: undefined;
  Firm: { firmId: string };
  PlanEditor: { planId: string };
  Offer: { offerId: string };
  OfferText: undefined;
  AgendaSettings: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

type Props = { /** Firma bilgisi hiç girilmemiş yeni kurulum. */ needsSetup: boolean };

/** İptali istenen fatura alıcı onaylayana kadar geçerlidir; ikincisi bilerek kesilsin. */
function confirmSecondInvoice(belgeNo: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      "Önceki Faturanın İptali Bekleniyor",
      `Bu formun ${belgeNo} numaralı faturası için iptal talebi gönderildi. İptal kesinleşmeden yeni fatura keserseniz iki fatura da geçerli kalabilir. Yeni fatura kesilsin mi?`,
      [
        { text: "Vazgeç", style: "cancel", onPress: () => resolve(false) },
        { text: "Yeni Fatura Kes", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) }
    );
  });
}

/** İmzalı formdan fatura ekranı için alıcı + kalem + not. */
async function prefillFromForm(formId: string): Promise<InvoicePrefill | null> {
  const form = await getForm(formId);
  if (!form) return null;
  if (form.invoiceEttn) {
    const belgeNo = form.invoiceBelgeNo || form.invoiceEttn;
    if (!form.invoiceCancelling) {
      Alert.alert("Fatura zaten kesildi", `Bu forma bağlı fatura: ${belgeNo}`);
      return null;
    }
    if (!(await confirmSecondInvoice(belgeNo))) return null;
  }
  return buildInvoicePrefill(form, buyerForInvoice(form, await savedBuyerForForm(form)));
}

/** Taslak oluşunca faturayı forma bağlar. */
async function linkInvoiceToForm(formId: string, ettn: string, belgeNo: string) {
  try {
    const form = await getForm(formId);
    if (form) {
      await saveForm(linkInvoice(form, { ettn, belgeNo }, new Date()));
    }
  } catch (err) {
    console.warn("fatura forma bağlanamadı", err);
  }
}

/** Taslak form düzenlemeye, imzalı form belgeye açılır. */
const formRoute = (form: TreatmentForm) =>
  form.status === "draft"
    ? (["TreatmentForm", { formId: form.id }] as const)
    : (["TreatmentSign", { formId: form.id }] as const);

export function AppNavigator({ needsSetup }: Props) {
  const { gib, requireGib } = useGib();
  // Oluşan ya da düzenlenen taslak, arkada açık duran listeye buradan geçer.
  const [changedDocument, setChangedDocument] = useState<GibDocument | null>(null);
  // Artınca liste GİB'den yenilenir (oluşan taslağın belgesi bulunamadıysa).
  const [listVersion, setListVersion] = useState(0);

  /** İmzalı formdan fatura; GİB girişi yoksa önce onu ister. */
  function cutInvoice(formId: string, open: (params: { prefill: InvoicePrefill; formId: string }) => void) {
    prefillFromForm(formId).then(
      (prefill) => {
        if (prefill) requireGib(() => open({ prefill, formId }));
      },
      (err) => Alert.alert("Fatura açılamadı", String(err?.message ?? err))
    );
  }

  const linking = useMemo<LinkingOptions<RootStackParamList>>(
    () => ({
      prefixes: ["gibportal://", "https://gibportal.example.com"],
      config: {
        screens: {
          Main: {
            screens: { Home: "", Agenda: "agenda", Firms: "firms", Documents: "treatments", Invoices: "invoices" },
          },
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
            background: colors.background,
            primary: colors.primary,
          },
        }}
      >
        <Stack.Navigator
          initialRouteName={needsSetup ? "Setup" : "Main"}
          screenOptions={{ headerShown: false }}
          // Bir ekran hata verirse yalnız o ekran etkilenir.
          screenLayout={({ children, navigation }) => (
            <ErrorBoundary onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}>
              {children}
            </ErrorBoundary>
          )}
        >
          <Stack.Screen name="Setup">
            {({ navigation }) => (
              <SetupScreen onDone={() => navigation.replace("Main")} onRestore={() => navigation.navigate("DriveBackup")} />
            )}
          </Stack.Screen>
          <Stack.Screen name="Main">
            {({ navigation }) => (
              <MainTabs
                changedDocument={changedDocument}
                listVersion={listVersion}
                onCutInvoice={cutInvoice}
                onOpenVisitForm={(visit) => {
                  visitFormTarget(visit).then(
                    ({ form, customer }) =>
                      form
                        ? navigation.navigate(...formRoute(form))
                        : navigation.navigate("TreatmentForm", { visitId: visit.id, customer }),
                    (err) => Alert.alert("Form açılamadı", String(err?.message ?? err))
                  );
                }}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="InvoiceDraft">
            {({ navigation, route }) => (
              <DraftWithSession onClose={() => navigation.goBack()}>
                <InvoiceDraftScreen
                  gib={gib}
                  onBack={() => navigation.goBack()}
                  onEditBankInfo={() => navigation.navigate("BankInfo")}
                  prefill={route.params?.prefill}
                  repeatBuyer={route.params?.repeatBuyer}
                  edit={route.params?.edit}
                  onEditDraft={(edit) => navigation.replace("InvoiceDraft", { edit })}
                  onDraftChanged={setChangedDocument}
                  onListOutdated={() => setListVersion((v) => v + 1)}
                  onDraftCreated={(doc) => {
                    const formId = route.params?.formId;
                    // Deneme faturası gerçek forma bağlanmaz.
                    if (formId && !gib.isDemo) {
                      linkInvoiceToForm(formId, doc.ettn, doc.belgeNo);
                    }
                  }}
                />
              </DraftWithSession>
            )}
          </Stack.Screen>
          <Stack.Screen name="Firm">
            {({ navigation, route }) => (
              <FirmScreen
                firmId={route.params.firmId}
                onBack={() => navigation.goBack()}
                onCreateInvoice={(buyer) => requireGib(() => navigation.navigate("InvoiceDraft", { repeatBuyer: buyer }))}
                onOpenForm={(form) => navigation.navigate(...formRoute(form))}
                onOpenPlan={(planId) => navigation.navigate("PlanEditor", { planId })}
                onOpenOffer={(offerId) => navigation.navigate("Offer", { offerId })}
                onCreatePlan={(musteriAdi) => {
                  startPlan(musteriAdi).then(
                    (plan) => navigation.navigate("PlanEditor", { planId: plan.id }),
                    (err) => Alert.alert("Risk analizi oluşturulamadı", String(err?.message ?? err))
                  );
                }}
                onCreateOffer={(musteriAdi, yer) => {
                  startOffer(musteriAdi, yer).then(
                    (offer) => navigation.navigate("Offer", { offerId: offer.id }),
                    (err) => Alert.alert("Teklif oluşturulamadı", String(err?.message ?? err))
                  );
                }}
                onCreateForm={(buyer) =>
                  navigation.navigate("TreatmentForm", { customer: customerFromBuyer(buyer) })
                }
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="PlanEditor">
            {({ navigation, route }) => (
              <PlanEditorScreen planId={route.params.planId} onBack={() => navigation.goBack()} />
            )}
          </Stack.Screen>
          <Stack.Screen name="Offer">
            {({ navigation, route }) => (
              <OfferScreen
                offerId={route.params.offerId}
                onBack={() => navigation.goBack()}
                onOpenText={() => navigation.navigate("OfferText")}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="OfferText">
            {({ navigation }) => <OfferTextScreen onBack={() => navigation.goBack()} />}
          </Stack.Screen>
          <Stack.Screen name="AgendaSettings">
            {({ navigation }) => <AgendaSettingsScreen onBack={() => navigation.goBack()} />}
          </Stack.Screen>
          <Stack.Screen name="BankInfo">
            {({ navigation }) => <BankInfoScreen onBack={() => navigation.goBack()} />}
          </Stack.Screen>
          <Stack.Screen name="DriveBackup">
            {({ navigation }) => <DriveBackupScreen onBack={() => navigation.goBack()} />}
          </Stack.Screen>
          <Stack.Screen name="FirmProfile">
            {({ navigation }) => <FirmProfileScreen onBack={() => navigation.goBack()} />}
          </Stack.Screen>
          <Stack.Screen name="TreatmentForm">
            {({ navigation, route }) => (
              <TreatmentFormScreen
                formId={route.params?.formId}
                copyFromId={route.params?.copyFromId}
                copyMode={route.params?.copyMode}
                customer={route.params?.customer}
                visitId={route.params?.visitId}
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
                onCutInvoice={(formId) => cutInvoice(formId, (params) => navigation.navigate("InvoiceDraft", params))}
                onDone={() => navigation.goBack()}
              />
            )}
          </Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

/**
 * Fatura yazılırken oturum düşerse yazılanlar kalır, altta giriş çubuğu çıkar.
 * Denemede açılan fatura ise denemeyle kapanır; sonra gerçek hesapla girilince
 * örnek bilgiler GİB'e gönderilemesin.
 */
function DraftWithSession({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const { demo } = useGib();
  const { bottom } = useSafeAreaInsets();
  const openedInDemo = useRef(demo);
  if (openedInDemo.current && !demo) {
    return (
      <View style={{ flex: 1, justifyContent: "center", gap: spacing.md, padding: spacing.xl, backgroundColor: colors.background }}>
        <Text style={{ color: colors.textMuted, textAlign: "center" }}>Deneme modu kapandı, örnek fatura silindi.</Text>
        <Button title="Geri dön" onPress={onClose} />
      </View>
    );
  }
  return <WithExpiredBar bottomInset={bottom}>{children}</WithExpiredBar>;
}

/** İlk kurulum. Yedekten dönülünce firma bilgisi geldiyse kendiliğinden geçilir. */
function SetupScreen({ onDone, onRestore }: { onDone: () => void; onRestore: () => void }) {
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getFirmProfile().then(
        (profile) => {
          if (active && profile.firmaAdi.trim()) onDone();
        },
        (err) => console.warn("firma bilgisi okunamadı", err)
      );
      return () => {
        active = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );
  return (
    <FirmProfileScreen
      onBack={onDone}
      setup={{
        onRestore,
        onSkip: () => {
          skipSetup().catch((err) => console.warn("kurulum durumu yazılamadı", err));
          onDone();
        },
      }}
    />
  );
}
