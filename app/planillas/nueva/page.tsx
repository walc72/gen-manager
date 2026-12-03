import { PlanillaForm } from "./form";

// Página estática: el formulario carga el catálogo del lado del cliente, así abre sin señal.
export default function NuevaPlanilla() {
  return (
    <>
      <h1>Nueva planilla de GG</h1>
      <PlanillaForm />
    </>
  );
}
