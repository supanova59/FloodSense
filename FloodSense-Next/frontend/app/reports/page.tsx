import type { Metadata } from "next";
import ReportsView from "../../components/views/ReportsView";

export const metadata: Metadata = { title: "Community reports" };

export default function ReportsPage() {
  return <ReportsView />;
}
