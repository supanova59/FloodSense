import type { Metadata } from "next";
import RoutesView from "../../components/views/RoutesView";

export const metadata: Metadata = { title: "Route intelligence" };

export default function RoutesPage() {
  return <RoutesView />;
}
