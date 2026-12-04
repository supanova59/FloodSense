import { redirect } from "next/navigation";

// Older links used /streets for the neighbourhood view.
export default function StreetsPage() {
  redirect("/neighbourhood");
}
