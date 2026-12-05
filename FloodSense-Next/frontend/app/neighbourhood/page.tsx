import type { Metadata } from "next";
import StreetMonitor from "../../components/StreetMonitor";

export const metadata: Metadata = { title: "My neighbourhood" };

export default function NeighbourhoodPage() {
  return <StreetMonitor />;
}
