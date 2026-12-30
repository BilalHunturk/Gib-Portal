import React, { useMemo, useState } from "react";
import { NavigationContainer, DefaultTheme } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { LoginScreen } from "../screens/LoginScreen";
import { InvoiceListScreen } from "../screens/InvoiceListScreen";
import { InvoiceDraftScreen } from "../screens/InvoiceDraftScreen";
import { BankInfoScreen } from "../screens/BankInfoScreen";
import type { GibDocument } from "../models/gibDocument";
import type { DraftEditTarget } from "../screens/invoice-draft/domain/draftEdit";
import { GibService } from "../services/gib";
import { ErrorBoundary } from "../ui";
import { FirmProfileScreen } from "../screens/treatment/FirmProfileScreen";
import { TreatmentFormScreen } from "../screens/treatment/TreatmentFormScreen";
import { TreatmentSignScreen } from "../screens/treatment/TreatmentSignScreen";
import { TreatmentArchiveScreen } from "../screens/treatment/TreatmentArchiveScreen";
import { DriveBackupScreen } from "../screens/treatment/DriveBackupScreen";
import { FirmListScreen } from "../screens/firms/FirmListScreen";
import { FirmScreen } from "../screens/firms/FirmScreen";
import { PlanEditorScreen } from "../screens/plan/PlanEditorScreen";
import { PlanListScreen } from "../screens/plan/PlanListScreen";
import { OfferListScreen } from "../screens/offer/OfferListScreen";
import { OfferScreen } from "../screens/offer/OfferScreen";
import { OfferTextScreen } from "../screens/offer/OfferTextScreen";
import { startOffer } from "../modules/offer/newOffer";
import { searchBuyers } from "../modules/buyers/buyerRepository";
import type { SavedBuyer } from "../modules/buyers/buyer.types";
import { CustomerDraft, customerFromBuyer } from "../modules/treatment/customer";
import { linkInvoice } from "../modules/treatment/formRules";
import { InvoicePrefill, buildInvoicePrefill, buyerForInvoice } from "../modules/treatment/invoicePrefill";
import { SETTING_KEYS, getForm, getSetting, saveForm, setSetting } from "../modules/treatment/treatmentDb";
import { Alert } from "react-native";

export type RootStackParamList = {
  Login: undefined;
  InvoiceList: undefined;
  InvoiceDraft:
    | { prefill?: InvoicePrefill; repeatBuyer?: SavedBuyer; formId?: string; edit?: DraftEditTarget }
    | undefined;
  FirmProfile: undefined;
  TreatmentForm:
    | { formId?: string; copyFromId?: string; copyMode?: "copy" | "correction"; customer?: CustomerDraft }
    | undefined;
  TreatmentSign: { formId: string };
  TreatmentArchive: undefined;
  DriveBackup: undefined;
  BankInfo: undefined;
  PlanList: undefined;
  FirmList: undefined;
  Firm: { firmId: string };
  PlanEditor: { planId: string };
  OfferList: undefined;
  Offer: { offerId: string };
  OfferText: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

type Props = {
  gib: GibService;
  loggedIn: boolean;
  autoLoginError: string;
  onLoggedIn: () => void;
  onLogout: () => void;
};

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
  // Formda yalnızca serbest müşteri adı var (VKN yok): faturanın alıcısı
  // fatura ekranında VKN/TCKN ile girilir; kalem ve not yine dolu gelir.
  const saved = form.buyerVknTckn
    ? (await searchBuyers(form.buyerVknTckn, 5)).find((b) => b.vknTckn === form.buyerVknTckn)
    : undefined;
  const buyer = buyerForInvoice(form, saved);
  const lastPrice = await getSetting(SETTING_KEYS.sonIlaclamaFiyati, "");
  return buildInvoicePrefill(form, buyer, lastPrice);
}

/** Taslak oluşunca faturayı forma bağlar ve fiyatı bir sonraki fatura için hatırlar. */
async function linkInvoiceToForm(formId: string, ettn: string, belgeNo: string, birimFiyat: string) {
  try {
    const form = await getForm(formId);
    if (form) {
      await saveForm(linkInvoice(form, { ettn, belgeNo }, new Date()));
    }
    if (birimFiyat.trim()) {
      await setSetting(SETTING_KEYS.sonIlaclamaFiyati, birimFiyat.trim());
    }
  } catch (err) {
    console.warn("fatura forma bağlanamadı", err);
  }
}

export function AppNavigator({
  gib,
  loggedIn,
  autoLoginError,
  onLoggedIn,
  onLogout,
}: Props) {
  // Oluşan ya da düzenlenen taslak, arkada açık duran listeye buradan geçer.
  const [changedDocument, setChangedDocument] = useState<GibDocument | null>(null);
  // Artınca liste GİB'den yenilenir (oluşan taslağın belgesi bulunamadıysa).
  const [listVersion, setListVersion] = useState(0);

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
          TreatmentArchive: "treatments",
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
        <Stack.Navigator
          screenOptions={{ headerShown: false }}
          // Bir ekran hata verirse yalnız o ekran etkilenir.
          screenLayout={({ children, navigation }) => (
            <ErrorBoundary onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}>
              {children}
            </ErrorBoundary>
          )}
        >
          {!loggedIn ? (
            <Stack.Screen name="Login">
              {() => (
                <LoginScreen
                  gib={gib}
                  onLoggedIn={onLoggedIn}
                  autoLoginError={autoLoginError}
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
                    onRepeatInvoice={(buyer) =>
                      navigation.navigate("InvoiceDraft", { repeatBuyer: buyer })
                    }
                    onEditDraft={(edit) => navigation.navigate("InvoiceDraft", { edit })}
                    changedDocument={changedDocument}
                    listVersion={listVersion}
                    menuSections={[
                      { label: "Firmalar", onPress: () => navigation.navigate("FirmList") },
                      { label: "İlaçlama formları", onPress: () => navigation.navigate("TreatmentArchive") },
                      { label: "Risk analizi", onPress: () => navigation.navigate("PlanList") },
                      { label: "Teklifler", onPress: () => navigation.navigate("OfferList") },
                    ]}
                    menuSettings={[
                      { label: "Firma bilgileri", onPress: () => navigation.navigate("FirmProfile") },
                      { label: "Banka bilgileri", onPress: () => navigation.navigate("BankInfo") },
                      { label: "Yedekleme", onPress: () => navigation.navigate("DriveBackup") },
                    ]}
                  />
                )}
              </Stack.Screen>
              <Stack.Screen name="InvoiceDraft">
                {({ navigation, route }) => (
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
                    onDraftCreated={(doc, birimFiyat) => {
                      const formId = route.params?.formId;
                      if (formId) {
                        linkInvoiceToForm(formId, doc.ettn, doc.belgeNo, birimFiyat);
                      }
                    }}
                  />
                )}
              </Stack.Screen>
              <Stack.Screen name="TreatmentArchive">
                {({ navigation }) => (
                  <TreatmentArchiveScreen
                    onBack={() => navigation.goBack()}
                    onNewForm={() => navigation.navigate("TreatmentForm")}
                    onEditDraft={(formId) => navigation.navigate("TreatmentForm", { formId })}
                    onOpenSigned={(formId) => navigation.navigate("TreatmentSign", { formId })}
                    onCutInvoice={async (formId) => {
                      const prefill = await prefillFromForm(formId);
                      if (prefill) {
                        navigation.navigate("InvoiceDraft", { prefill, formId });
                      }
                    }}
                    onOpenProfile={() => navigation.navigate("FirmProfile")}
                    onOpenBackup={() => navigation.navigate("DriveBackup")}
                    onCopy={(formId, mode) => navigation.navigate("TreatmentForm", { copyFromId: formId, copyMode: mode })}
                  />
                )}
              </Stack.Screen>
              <Stack.Screen name="FirmList">
                {({ navigation }) => (
                  <FirmListScreen
                    gib={gib}
                    onBack={() => navigation.goBack()}
                    onOpenFirm={(firmId) => navigation.navigate("Firm", { firmId })}
                  />
                )}
              </Stack.Screen>
              <Stack.Screen name="Firm">
                {({ navigation, route }) => (
                  <FirmScreen
                    gib={gib}
                    firmId={route.params.firmId}
                    onBack={() => navigation.goBack()}
                    onCreateInvoice={(buyer) => navigation.navigate("InvoiceDraft", { repeatBuyer: buyer })}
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
              <Stack.Screen name="PlanList">
                {({ navigation }) => (
                  <PlanListScreen
                    onBack={() => navigation.goBack()}
                    onOpenPlan={(planId) => navigation.navigate("PlanEditor", { planId })}
                  />
                )}
              </Stack.Screen>
              <Stack.Screen name="PlanEditor">
                {({ navigation, route }) => (
                  <PlanEditorScreen planId={route.params.planId} onBack={() => navigation.goBack()} />
                )}
              </Stack.Screen>
              <Stack.Screen name="OfferList">
                {({ navigation }) => (
                  <OfferListScreen
                    onBack={() => navigation.goBack()}
                    onOpenOffer={(offerId) => navigation.navigate("Offer", { offerId })}
                    onOpenText={() => navigation.navigate("OfferText")}
                  />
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
                    onCutInvoice={async (formId) => {
                      const prefill = await prefillFromForm(formId);
                      if (prefill) {
                        navigation.navigate("InvoiceDraft", { prefill, formId });
                      }
                    }}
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
