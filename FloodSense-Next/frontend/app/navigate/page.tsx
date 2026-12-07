import type { Metadata } from "next";
import NavigatorView from "../../components/views/NavigatorView";

export const metadata: Metadata = { title: "Navigator" };

export default function NavigatePage() {
  return <NavigatorView />;
}
