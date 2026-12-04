import type { Metadata } from "next";
import RiskView from "../../components/views/RiskView";

export const metadata: Metadata = { title: "Risk explorer" };

export default function RiskPage() {
  return <RiskView />;
}
