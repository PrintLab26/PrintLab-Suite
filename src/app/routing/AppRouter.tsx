import { Navigate, Route, Routes } from "react-router-dom";
import { FoundationPage } from "../../features/foundation/FoundationPage";
import { SignInPage } from "../../features/access/SignInPage";
import { AccessManagementPage } from "../../features/access/AccessManagementPage";

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<FoundationPage />} />
      <Route path="/sign-in" element={<SignInPage />} />
      <Route path="/access-management" element={<AccessManagementPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
