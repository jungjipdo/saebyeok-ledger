import { redirect } from "next/navigation";

export default function ConsolePage() {
  redirect("/demo?step=5");
}
