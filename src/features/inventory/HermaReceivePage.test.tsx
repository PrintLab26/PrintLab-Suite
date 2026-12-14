import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { I18nProvider } from "../../shared/i18n/I18nProvider";
import { HermaReceivePage } from "./HermaReceivePage";

const mocks = vi.hoisted(() => ({ getSession: vi.fn(), signOut: vi.fn(), onAuthStateChange: vi.fn(), load: vi.fn(), list: vi.fn(), add: vi.fn(), sync: vi.fn() }));
vi.mock("../../shared/api/supabaseBrowserClient", () => ({ getSupabaseBrowserClient: () => ({ auth: { getSession: mocks.getSession, signOut: mocks.signOut, onAuthStateChange: mocks.onAuthStateChange } }) }));
vi.mock("./hermaOfflineStore", () => ({ loadHermaSnapshot: mocks.load, listHermaDrafts: mocks.list, addHermaDraft: mocks.add }));
vi.mock("./hermaOfflineSync", () => ({ syncHermaDraft: mocks.sync }));
vi.mock("./hermaOfflinePrepare", () => ({ prepareHermaOffline: vi.fn() }));
vi.mock("./HermaCamera", () => ({ HermaCamera: ({ onCode }: { onCode: (code: string) => void }) => <button onClick={() => { onCode("0000000000000"); }}>Camera test</button> }));
vi.mock("./HermaAdoptionReview", () => ({ HermaAdoptionReview: ({ drafts }: { drafts: { capture: { productId: string } }[] }) => <div>{drafts.map(d => <p key={d.capture.productId}>{d.capture.productId}</p>)}<button disabled>Adopt and confirm</button></div> }));
vi.mock("../access/ProtectedAccessGate", () => ({ ProtectedAccessGate: ({ children }: { children: React.ReactNode }) => <>{children}</> }));

const token = `x.${btoa(JSON.stringify({ session_id: "session" }))}.x`;
const snapshot = { userId: "user", sessionId: "session", preparationId: "prep", preparedAt: "2026-12-10T00:00:00Z", mappings: [{ barcode: "0000000000000", active: true, defaultProductId: "p", version: 3, products: [{ productId: "p", widthMm: 330, active: true }] }], products: [{ id: "p", name: "TEST ONLY material", widthMm: 330, version: 2 }], orders: [] };
beforeEach(() => {
  mocks.signOut.mockReset();
  mocks.getSession.mockResolvedValue({ data: { session: { user: { id: "user" }, access_token: token } } });
  mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
  mocks.load.mockResolvedValue(snapshot); mocks.list.mockResolvedValue([]); mocks.add.mockReset().mockResolvedValue("draft"); mocks.sync.mockReset().mockResolvedValue({ status: "synced" });
});

it("keeps saved drafts when signing out locally with an offline server error", async () => {
  const savedDraft = { status: "pending", capture: { draftId: "draft", userId: "user", barcode: "0000000000000" } };
  mocks.list.mockResolvedValue([savedDraft]);
  mocks.signOut.mockImplementation(() => { mocks.getSession.mockResolvedValue({ data: { session: null }, error: null }); return Promise.resolve({ error: new Error("offline") }); });
  const user = userEvent.setup(); render(<I18nProvider><HermaReceivePage /></I18nProvider>);
  await user.click(await screen.findByRole("button", { name: "Sign out" }));
  expect(screen.getByRole("alertdialog")).toHaveTextContent("Saved HERMA drafts stay on this device");
  await user.click(screen.getByRole("button", { name: "Sign out on this device" }));
  expect(await screen.findByRole("status")).toHaveTextContent("Server sign-out could not be confirmed");
  expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
  expect(mocks.add).not.toHaveBeenCalled(); expect(mocks.sync).not.toHaveBeenCalled();
  expect(savedDraft.status).toBe("pending");
});

it("allows cancellation and reports an unverified sign-out", async () => {
  mocks.signOut.mockResolvedValue({ error: new Error("failure") });
  const user = userEvent.setup(); render(<I18nProvider><HermaReceivePage /></I18nProvider>);
  await user.click(await screen.findByRole("button", { name: "Sign out" }));
  await user.click(screen.getByRole("button", { name: "Stay signed in" }));
  expect(mocks.signOut).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Sign out" }));
  await user.click(screen.getByRole("button", { name: "Sign out on this device" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Sign-out could not be verified");
});

it("requires a review before saving a camera-scanned receipt", async () => {
  const user = userEvent.setup();
  render(<I18nProvider><HermaReceivePage /></I18nProvider>);
  await user.click(await screen.findByRole("button", { name: "Camera test" }));
  expect(screen.getByText("TEST ONLY material · 330 mm")).toBeInTheDocument();
  expect(mocks.add).not.toHaveBeenCalled(); expect(mocks.sync).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText("Metres per roll"), "4000");
  await user.type(screen.getByLabelText("Rolls received"), "2");
  await user.click(screen.getByRole("button", { name: "Review batch" }));
  expect(screen.getByText("2 rolls · 8000 m")).toBeInTheDocument();
  expect(mocks.add).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Confirm batch" }));
  await waitFor(() => { expect(mocks.add).toHaveBeenCalledOnce(); });
  expect(mocks.add.mock.calls[0]?.[0]).toMatchObject({ status: "pending", capture: { preparationId: "prep", productId: "p", widthMm: 330, rows: [{ metres: 4000, count: 2, orderedCount: 0 }] } });
});

it("keeps an unsaved receipt review when the access token refreshes", async () => {
  const user = userEvent.setup();
  render(<I18nProvider><HermaReceivePage /></I18nProvider>);
  await user.click(await screen.findByRole("button", { name: "Camera test" }));
  await user.type(screen.getByLabelText("Metres per roll"), "4000");
  await user.type(screen.getByLabelText("Rolls received"), "2");
  await user.click(screen.getByRole("button", { name: "Review batch" }));
  const callback = mocks.onAuthStateChange.mock.calls[0]?.[0] as (event: string) => void;
  act(() => { callback("TOKEN_REFRESHED"); });
  expect(screen.getByText("2 rolls · 8000 m")).toBeInTheDocument();
  expect(mocks.add).not.toHaveBeenCalled();
});

it("warns when a saved draft needs review instead of reporting a receipt", async () => {
  mocks.sync.mockResolvedValue({ status: "review", reviewReason: "PRINTLAB_OFFLINE_ORDER_CHANGED" });
  const user = userEvent.setup();
  render(<I18nProvider><HermaReceivePage /></I18nProvider>);
  await user.click(await screen.findByRole("button", { name: "Camera test" }));
  await user.type(screen.getByLabelText("Metres per roll"), "4000");
  await user.type(screen.getByLabelText("Rolls received"), "2");
  await user.click(screen.getByRole("button", { name: "Review batch" }));
  await user.click(screen.getByRole("button", { name: "Confirm batch" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Synchronization could not be confirmed");
});

it("hides other users' draft details until protected review is opened", async () => {
  mocks.list.mockResolvedValue([{ status: "pending", capture: { draftId: "other", userId: "other-user", barcode: "0000000000000", productId: "private-product", widthMm: 330, capturedAt: "2026-12-10T00:00:00Z", orderId: null, varianceReason: null, rows: [{ count: 1, metres: 4000, orderedCount: 0 }] } }]);
  const user = userEvent.setup();
  render(<I18nProvider><HermaReceivePage /></I18nProvider>);
  expect(await screen.findByText("Another draft needs protected review.")).toBeInTheDocument();
  expect(screen.queryByText(/private-product/)).not.toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Review other drafts" }));
  expect(screen.getByText(/private-product/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Adopt and confirm" })).toBeDisabled();
});

it("keeps a proposed new width and mixed lengths together until confirmation", async () => {
  const template = { displayName: "TEST ONLY new width", supplierManufacturer: "TEST supplier", supplierProductCode: "TEST-1", reportingGroup: "", storageLocation: "TEST", lowStockCount: 2, technicalNotes: "", materialFamily: "", appearance: "", thicknessMicrometres: null, grammageGPerM2: null, treatmentSpecification: "", coreDiameterMm: null, faceMaterialCode: "", adhesiveCode: "", linerCode: "" };
  mocks.load.mockResolvedValue({ ...snapshot, products: [{ ...snapshot.products[0], template }] });
  const user = userEvent.setup(); render(<I18nProvider><HermaReceivePage /></I18nProvider>);
  await user.click(await screen.findByRole("button", { name: "Camera test" }));
  await user.selectOptions(screen.getByLabelText("Width"), "other");
  await user.type(screen.getByLabelText("Width (mm)"), "333");
  await user.click(screen.getByRole("button", { name: "Propose new product" }));
  expect(screen.getByLabelText("Product name")).toHaveValue("TEST ONLY new width");
  await user.click(screen.getByRole("button", { name: "Use these details" }));
  await user.type(screen.getByLabelText("Metres per roll"), "4000"); await user.type(screen.getByLabelText("Rolls received"), "2");
  await user.click(screen.getByRole("button", { name: "Add roll length" }));
  const secondGroup = within(screen.getByRole("group", { name: "Roll group 2" }));
  await user.type(secondGroup.getByLabelText("Metres per roll"), "3500"); await user.type(secondGroup.getByLabelText("Rolls received"), "1");
  await user.click(screen.getByRole("button", { name: "Review batch" }));
  expect(screen.getByText("3 rolls · 11500 m")).toBeInTheDocument(); expect(mocks.add).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Confirm batch" }));
  await waitFor(() => { expect(mocks.add).toHaveBeenCalledOnce(); });
  expect(mocks.add.mock.calls[0]?.[0]).toMatchObject({ capture: { widthMm: 333, orderId: null, newProduct: template, rows: [{ metres: 4000, count: 2 }, { metres: 3500, count: 1 }] } });
});
