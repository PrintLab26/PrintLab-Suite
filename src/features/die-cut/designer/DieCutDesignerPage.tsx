import { useMemo, useState } from "react";
import "./designer.css";
import type { SavedState } from "../../../domain/die-cut/engine";
import { DieCutDesigner } from "./DieCutDesigner";
import { createInMemoryDieDesignerAdapter } from "./inMemoryDesignerAdapter";

// Route element for /dies/designer. Loaded lazily by the router so the designer
// does not grow the main bundle (architecture §13).
export default function DieCutDesignerPage() {
  const [adapter] = useState(createInMemoryDieDesignerAdapter);
  const [base] = useState(() => adapter.loadBase());
  const callbacks = useMemo(() => ({ onSave: (state: SavedState) => { adapter.save(state); } }), [adapter]);
  return <section className="die-designer-page">
    <DieCutDesigner base={base} callbacks={callbacks} />
  </section>;
}
