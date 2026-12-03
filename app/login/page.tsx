import { Suspense } from "react";
import { entrar } from "./actions";
import { Formulario } from "./formulario";

export const metadata = { title: "Ingresar · GesJet" };

export default function Login(props: PageProps<"/login">) {
  return (
    <div className="mx-auto mt-12 max-w-sm rounded border bg-white p-6">
      <h1>Ingresar</h1>
      <Suspense>
        <Volver searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}

async function Volver({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const v = (await searchParams).volver;
  return <Formulario action={entrar} volver={typeof v === "string" ? v : "/"} />;
}
