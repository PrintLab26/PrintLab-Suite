const translations = {
  da: {
    dashboard:"Overblik", calculators:"Beregnere", inventory:"Lager", dies:"Stanser", scanner:"Scanner", prototypeNote:"Interaktiv designprototype — kun eksempeldata",
    overview:"Produktionsoverblik", overviewLead:"Alt dit team skal bruge til dagens trykproduktion.", newCalculation:"Ny beregning", stockItems:"Lagervarer", thisMonth:"denne måned", lowStock:"Lav lagerbeholdning", needsAttention:"Kræver opmærksomhed", expectedDelivery:"Forventet levering", arrivingTomorrow:"Ankommer i morgen", registeredDies:"Registrerede stanser", readyToUse:"Klar til brug",
    quickCalculation:"Hurtig beregning", labelEstimate:"Beregn en etiketproduktion", allCalculators:"Alle beregnere", labelWidth:"Etiketbredde", labelHeight:"Etikethøjde", quantity:"Antal", estimatedMaterial:"Anslået materiale", calculate:"Beregn", stockAttention:"Lager kræver opmærksomhed", twoItems:"2 varer skal gennemgås", viewInventory:"Se lager", low:"Lav",
    recentActivity:"Seneste aktivitet", latestUpdates:"Seneste opdateringer i suiten", labelCalculated:"Etiketproduktion beregnet", minutesAgo:"12 min siden", stockReceived:"Vare modtaget", hoursAgo:"2 timer siden", dieAdded:"Stanse føjet til bibliotek", yesterday:"I går",
    productionCalculators:"Produktionsberegnere", calculatorLead:"Hurtige, ensartede beregninger til den daglige trykproduktion.", labelCalculator:"Etiketberegner", labelToolDesc:"Materialelængde, mellemrum og rulleestimat", rollCalculator:"Rulleberegner", rollToolDesc:"Diameter, længde og resterende lager", inkCalculator:"Blækberegner", inkToolDesc:"Dækning og forbrugsestimat", layoutCalculator:"Layoutberegner", layoutToolDesc:"På tværs, omkring og baneudnyttelse", costCalculator:"Omkostningsberegner", costToolDesc:"Materiale- og produktionspris", wasteCalculator:"Spildberegner", wasteToolDesc:"Opstartsspild og overproduktion", enterSpecs:"Indtast produktionsspecifikationer", livePreview:"Live resultat", verticalGap:"Lodret mellemrum", labelsAcross:"Etiketter på tværs", wasteAllowance:"Spildtillæg", calculateProduction:"Beregn produktion", calculationResult:"Beregningsresultat", labelsPerMetre:"Etiketter pr. meter", totalArea:"Samlet areal", withWaste:"Inklusive spild", saveCalculation:"Gem beregning",
    materialInventory:"Materialelager", inventoryLead:"Følg ruller, tilgængelighed og indgående varer.", addMaterial:"Tilføj materiale", all:"Alle", paper:"Papir", film:"Folie", material:"Materiale", type:"Type", width:"Bredde", available:"Tilgængelig", status:"Status", inStock:"På lager", noMaterials:"Ingen materialer fundet", adjustSearch:"Prøv at ændre din søgning eller filtrering.",
    dieLibrary:"Stansebibliotek", dieLead:"Find den rigtige stanse inden produktionen starter.", addDie:"Tilføj stanse", rectangular:"Rektangulær", round:"Rund", rounded:"Afrundet", inUse:"I brug",
    stockScanner:"Lagerscanner", scannerLead:"Scan en rulleetiket for at modtage, plukke eller kontrollere materiale.", positionBarcode:"Placér stregkoden inden for rammen", simulateScan:"Simulér scanning", scanResult:"Scanningsresultat", readyToScan:"Klar til scanning", resultAppears:"Materialedetaljer vises her.", rollId:"Rulle-ID", remaining:"Resterende", location:"Placering", pickMaterial:"Pluk materiale", receiveMaterial:"Modtag materiale"
  }
};

const state = { language: "en", view: "dashboard", filter: "all" };
const navButtons = document.querySelectorAll("[data-view]");
const views = document.querySelectorAll(".view");
const pageTitle = document.getElementById("page-title");
const toast = document.getElementById("toast");

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2600);
}

function switchView(viewName) {
  state.view = viewName;
  views.forEach(view => view.classList.toggle("active", view.id === `view-${viewName}`));
  navButtons.forEach(button => {
    const active = button.dataset.view === viewName;
    button.classList.toggle("active", active);
    if (button.closest(".sidebar")) active ? button.setAttribute("aria-current", "page") : button.removeAttribute("aria-current");
  });
  const activeView = document.getElementById(`view-${viewName}`);
  pageTitle.textContent = activeView.dataset[`title${state.language === "da" ? "Da" : "En"}`];
  history.replaceState(null, "", `#${viewName}`);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

navButtons.forEach(button => button.addEventListener("click", () => switchView(button.dataset.view)));
document.querySelectorAll("[data-go]").forEach(button => button.addEventListener("click", () => switchView(button.dataset.go)));

document.querySelectorAll(".language").forEach(button => button.addEventListener("click", () => {
  state.language = button.dataset.language;
  document.documentElement.lang = state.language;
  document.querySelectorAll(".language").forEach(item => {
    const active = item === button;
    item.classList.toggle("active", active);
    item.setAttribute("aria-pressed", active);
  });
  document.querySelectorAll("[data-i18n]").forEach(element => {
    if (!element.dataset.original) element.dataset.original = element.textContent;
    element.textContent = state.language === "da" ? translations.da[element.dataset.i18n] || element.dataset.original : element.dataset.original;
  });
  document.getElementById("inventory-search").placeholder = state.language === "da" ? "Søg i materialer…" : "Search materials…";
  switchView(state.view);
}));

document.getElementById("theme-toggle").addEventListener("click", event => {
  const root = document.documentElement;
  const dark = root.dataset.theme !== "dark";
  root.dataset.theme = dark ? "dark" : "light";
  event.currentTarget.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
});

function calculateLabel(width, height, gap, quantity, across, waste) {
  const safeAcross = Math.max(1, across);
  const rawMetres = ((height + gap) * Math.ceil(quantity / safeAcross)) / 1000;
  const length = rawMetres * (1 + waste / 100);
  return { length, perMetre: (1000 / (height + gap)) * safeAcross, area: (width * height * quantity) / 1000000 };
}

document.getElementById("quick-calculate").addEventListener("click", () => {
  const height = Number(document.getElementById("quick-height").value) || 1;
  const quantity = Number(document.getElementById("quick-quantity").value) || 1;
  const result = calculateLabel(1, height, 3, quantity, 1, 6.6);
  document.getElementById("quick-result").textContent = `${Math.round(result.length)} m`;
  showToast(state.language === "da" ? "Estimat opdateret" : "Estimate updated");
});

document.getElementById("label-form").addEventListener("submit", event => {
  event.preventDefault();
  const width = Number(document.getElementById("calc-width").value) || 1;
  const height = Number(document.getElementById("calc-height").value) || 1;
  const gap = Number(document.getElementById("calc-gap").value) || 0;
  const quantity = Number(document.getElementById("calc-qty").value) || 1;
  const across = Number(document.getElementById("calc-across").value) || 1;
  const waste = Number(document.getElementById("calc-waste").value) || 0;
  const result = calculateLabel(width, height, gap, quantity, across, waste);
  document.getElementById("result-length").textContent = result.length.toFixed(1);
  document.getElementById("result-per-metre").textContent = result.perMetre.toFixed(1);
  document.getElementById("result-area").textContent = `${result.area.toFixed(1)} m²`;
  document.getElementById("result-waste").textContent = `${waste}%`;
  showToast(state.language === "da" ? "Produktionen er beregnet" : "Production calculated");
});

document.getElementById("save-calculation").addEventListener("click", () => showToast(state.language === "da" ? "Beregning gemt i prototypen" : "Calculation saved in prototype"));
document.getElementById("add-material").addEventListener("click", () => showToast(state.language === "da" ? "Tilføj materiale — konceptflow" : "Add material — concept flow"));

const inventoryRows = [...document.querySelectorAll(".inventory-row[data-category]")];
function filterInventory() {
  const query = document.getElementById("inventory-search").value.toLowerCase().trim();
  let visible = 0;
  inventoryRows.forEach(row => {
    const matchesText = row.textContent.toLowerCase().includes(query);
    const matchesFilter = state.filter === "all" || row.dataset.category === state.filter || (state.filter === "low" && row.querySelector(".status.low"));
    const show = matchesText && matchesFilter;
    row.style.display = show ? "grid" : "none";
    if (show) visible++;
  });
  document.getElementById("inventory-empty").style.display = visible ? "none" : "block";
}
document.getElementById("inventory-search").addEventListener("input", filterInventory);
document.querySelectorAll(".filter").forEach(button => button.addEventListener("click", () => {
  state.filter = button.dataset.filter;
  document.querySelectorAll(".filter").forEach(item => item.classList.toggle("active", item === button));
  filterInventory();
}));

const toolNames = { label:"Label calculator", roll:"Roll calculator", ink:"Ink calculator", layout:"Layout calculator", cost:"Cost calculator", waste:"Waste calculator" };
document.querySelectorAll(".tool-card").forEach(card => card.addEventListener("click", () => {
  document.querySelectorAll(".tool-card").forEach(item => item.classList.toggle("selected", item === card));
  document.getElementById("calculator-title").textContent = toolNames[card.dataset.tool];
  if (card.dataset.tool !== "label") showToast(state.language === "da" ? "Dette beregnermodul er vist som koncept" : "This calculator module is shown as a concept");
}));

document.getElementById("simulate-scan").addEventListener("click", event => {
  event.currentTarget.disabled = true;
  event.currentTarget.querySelector("span:last-child").textContent = state.language === "da" ? "Scanner…" : "Scanning…";
  setTimeout(() => {
    document.getElementById("scan-placeholder").hidden = true;
    document.getElementById("scan-data").hidden = false;
    event.currentTarget.disabled = false;
    event.currentTarget.querySelector("span:last-child").textContent = state.language === "da" ? "Scan igen" : "Scan again";
    showToast(state.language === "da" ? "Rulle R-00842 fundet" : "Roll R-00842 found");
  }, 750);
});

const initialView = location.hash.replace("#", "");
if (["dashboard", "calculators", "inventory", "dies", "scanner"].includes(initialView)) switchView(initialView);
