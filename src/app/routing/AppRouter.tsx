import { Navigate, Route, Routes } from "react-router-dom";
import { FoundationPage } from "../../features/foundation/FoundationPage";

export function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<FoundationPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
