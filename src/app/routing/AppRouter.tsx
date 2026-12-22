import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { FoundationPage } from "../../features/foundation/FoundationPage";
import { SignInPage } from "../../features/access/SignInPage";
import { AccessManagementPage } from "../../features/access/AccessManagementPage";
import { OwnerEmergencyRecoveryPage } from "../../features/access/OwnerEmergencyRecoveryPage";
import { OwnerSecurityPage } from "../../features/access/OwnerSecurityPage";
import { ProtectedAccessGate } from "../../features/access/ProtectedAccessGate";
import { SubstrateProductsPage } from "../../features/inventory/SubstrateProductsPage";
import { CoatingProductsPage } from "../../features/inventory/CoatingProductsPage";
import { InventoryHistoryPage } from "../../features/inventory/InventoryHistoryPage";
import { InventoryHistoryExportPage } from "../../features/inventory/InventoryHistoryExportPage";
import { StockCorrectionPage } from "../../features/inventory/StockCorrectionPage";
import { StockCountPage } from "../../features/inventory/StockCountPage";
import { MaterialQrPage } from "../../features/inventory/MaterialQrPage";
import { MaterialScanPage } from "../../features/inventory/MaterialScanPage";
import { OfflineInventoryPage } from "../../features/inventory/OfflineInventoryPage";
import { HermaReceivePage } from "../../features/inventory/HermaReceivePage";
import { MySessionsPage } from "../../features/access/MySessionsPage";
import { HermaMappingSettingsPage } from "../../features/inventory/HermaMappingSettingsPage";
import { InventoryOrdersPage } from "../../features/inventory/InventoryOrdersPage";
import { NotificationRecipientsPage } from "../../features/inventory/NotificationRecipientsPage";
import { EmailReviewPage } from "../../features/inventory/EmailReviewPage";
import { TechnicalEventsPage } from "../../features/access/TechnicalEventsPage";
import { TechnicalRecipientsPage } from "../../features/access/TechnicalRecipientsPage";
import { ImportPreviewPage } from "../../features/inventory/ImportPreviewPage";
import { LegacyHistoryArchivePage } from "../../features/inventory/LegacyHistoryArchivePage";
import { QrCutoverPage } from "../../features/inventory/QrCutoverPage";
import { LabelCalculatorPage, LabelPresetSettingsPage } from "../../features/label-calculator/LabelCalculatorPage";

// Die module (slices 2-3), lazy-loaded so it does not grow the main bundle.
const DieLibraryPage = lazy(() => import("../../features/die-cut/library/DieLibraryPage"));
const DieCreatePage = lazy(() => import("../../features/die-cut/library/DieCreatePage"));
const DieProfilesPage = lazy(() => import("../../features/die-cut/library/DieProfilesPage"));
const DieRecordDesignerPage = lazy(() => import("../../features/die-cut/library/DieRecordDesignerPage"));
const DieDraftsPage = lazy(() => import("../../features/die-cut/drafts/DieDraftsPage"));
const dieFallback = <p role="status">Loading…</p>;

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<FoundationPage />} />
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/calculators/labels" element={<LabelCalculatorPage />} />
      <Route path="/calculators/labels/settings" element={<ProtectedAccessGate permissionCode="calculator.label_presets_manage"><LabelPresetSettingsPage /></ProtectedAccessGate>} />
      <Route path="/dies" element={<Suspense fallback={dieFallback}><DieLibraryPage /></Suspense>} />
      <Route path="/dies/new" element={<ProtectedAccessGate permissionCode="dies.records_manage"><Suspense fallback={dieFallback}><DieCreatePage /></Suspense></ProtectedAccessGate>} />
      <Route path="/dies/profiles" element={<ProtectedAccessGate permissionCode="dies.settings_manage"><Suspense fallback={dieFallback}><DieProfilesPage /></Suspense></ProtectedAccessGate>} />
      <Route path="/dies/designer" element={<Suspense fallback={dieFallback}><DieCreatePage mode="design" /></Suspense>} />
      <Route path="/dies/designer/:id" element={<Suspense fallback={dieFallback}><DieRecordDesignerPage /></Suspense>} />
      <Route path="/dies/drafts" element={<Suspense fallback={dieFallback}><DieDraftsPage /></Suspense>} />
      <Route path="/access-management" element={<ProtectedAccessGate><AccessManagementPage /></ProtectedAccessGate>} />
      <Route path="/owner-emergency-recovery" element={<OwnerEmergencyRecoveryPage />} />
      <Route path="/owner-security" element={<ProtectedAccessGate><OwnerSecurityPage /></ProtectedAccessGate>} />
      <Route path="/inventory/substrates" element={<SubstrateProductsPage />} />
      <Route path="/inventory/coatings" element={<CoatingProductsPage />} />
        <Route path="/inventory/history" element={<InventoryHistoryPage />} />
        <Route path="/inventory/history/export" element={<ProtectedAccessGate permissionCode="inventory.history_export"><InventoryHistoryExportPage /></ProtectedAccessGate>} />
      <Route path="/inventory/correction" element={<ProtectedAccessGate permissionCode="inventory.correct"><StockCorrectionPage /></ProtectedAccessGate>} />
      <Route path="/inventory/count" element={<ProtectedAccessGate permissionCode="inventory.correct"><StockCountPage /></ProtectedAccessGate>} />
      <Route path="/inventory/qr" element={<ProtectedAccessGate permissionCode="inventory.qr_replace"><MaterialQrPage /></ProtectedAccessGate>} />
      <Route path="/inventory/scan" element={<MaterialScanPage />} />
      <Route path="/inventory/offline" element={<OfflineInventoryPage />} />
      <Route path="/inventory/herma-receive" element={<HermaReceivePage />} />
      <Route path="/account/sessions" element={<MySessionsPage />} />
      <Route path="/inventory/herma-receive/settings" element={<ProtectedAccessGate permissionCode="inventory.products_manage"><HermaMappingSettingsPage /></ProtectedAccessGate>} />
      <Route path="/inventory/import" element={<ProtectedAccessGate permissionCode="owner.import_preview"><ImportPreviewPage /></ProtectedAccessGate>} />
      <Route path="/inventory/legacy-history" element={<ProtectedAccessGate permissionCode="owner.import_preview"><LegacyHistoryArchivePage /></ProtectedAccessGate>} />
      <Route path="/inventory/qr-cutover" element={<ProtectedAccessGate permissionCode="inventory.qr_replace"><QrCutoverPage /></ProtectedAccessGate>} />
      <Route path="/inventory/orders" element={<InventoryOrdersPage />} />
      <Route path="/inventory/notification-recipients" element={<ProtectedAccessGate permissionCode="inventory.notifications_manage"><NotificationRecipientsPage /></ProtectedAccessGate>} />
      <Route path="/inventory/email-review" element={<ProtectedAccessGate permissionCode="technical.integrations"><EmailReviewPage /></ProtectedAccessGate>} />
      <Route path="/technical-events" element={<ProtectedAccessGate permissionCode="technical.integrations"><TechnicalEventsPage /></ProtectedAccessGate>} />
      <Route path="/technical-recipients" element={<ProtectedAccessGate permissionCode="system.configure"><TechnicalRecipientsPage /></ProtectedAccessGate>} />
      <Route path="/inventory/coatings/settings" element={<ProtectedAccessGate permissionCode="inventory.products_manage"><CoatingProductsPage manage /></ProtectedAccessGate>} />
      <Route path="/inventory/substrates/settings" element={
        <ProtectedAccessGate permissionCode="inventory.products_manage">
          <SubstrateProductsPage manage />
        </ProtectedAccessGate>
      } />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
