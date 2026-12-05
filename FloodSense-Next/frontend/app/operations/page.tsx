import type { Metadata } from "next";
import OperationsView from "../../components/views/OperationsView";

export const metadata: Metadata = { title: "City operations" };

export default function OperationsPage() {
  return <OperationsView />;
}
